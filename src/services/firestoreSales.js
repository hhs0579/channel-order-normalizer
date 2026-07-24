import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore'
import { getFirestore } from 'firebase/firestore'
import { app } from '../firebase.js'

const db = getFirestore(app)
const RECORDS = 'sales_records'
const UPLOADS = 'sales_uploads'
const BATCH_SIZE = 450

function allParsedRecords(parsed, uploadId, sourceFileName) {
  const types = ['details', 'daily', 'channel', 'product', 'productOption']
  const lists = []
  for (const key of types) {
    for (const row of parsed[key] || []) {
      lists.push({
        ...row,
        uploadId,
        sourceFileName: row.sourceFileName || sourceFileName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    }
  }
  return lists
}

export async function saveSalesReportUpload({ fileName, parsed }) {
  const uploadRef = await addDoc(collection(db, UPLOADS), {
    fileName,
    detailCount: parsed.details.length,
    dailyCount: parsed.daily.length,
    channelCount: parsed.channel.length,
    productCount: parsed.product.length,
    productOptionCount: parsed.productOption.length,
    totalCount:
      parsed.details.length +
      parsed.daily.length +
      parsed.channel.length +
      parsed.product.length +
      parsed.productOption.length,
    createdAt: serverTimestamp(),
  })

  const uploadId = uploadRef.id
  const records = allParsedRecords(parsed, uploadId, fileName)

  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const batch = writeBatch(db)
    const chunk = records.slice(i, i + BATCH_SIZE)
    for (const data of chunk) {
      const ref = doc(collection(db, RECORDS))
      batch.set(ref, data)
    }
    await batch.commit()
  }

  return { uploadId, count: records.length }
}

/** Firestore Timestamp → 정렬용 숫자 (복합 인덱스 없이 클라이언트 정렬) */
function createdAtMs(data) {
  const t = data?.createdAt
  if (!t) return 0
  if (typeof t.toMillis === 'function') return t.toMillis()
  if (typeof t.seconds === 'number') return t.seconds * 1000
  return 0
}

function sortByCreatedDesc(items) {
  return items.sort((a, b) => createdAtMs(b) - createdAtMs(a))
}

export async function fetchSalesRecords(recordType = 'detail') {
  const q = query(collection(db, RECORDS), where('recordType', '==', recordType))
  const snap = await getDocs(q)
  return sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
}

export async function fetchUploads() {
  const snap = await getDocs(collection(db, UPLOADS))
  return sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
}

export async function fetchRecordsByUploadIds(recordType, uploadIds) {
  if (!uploadIds?.length) return []
  const idSet = new Set(uploadIds)
  const snap = await getDocs(query(collection(db, RECORDS), where('recordType', '==', recordType)))
  return sortByCreatedDesc(
    snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((r) => idSet.has(r.uploadId)),
  )
}

export async function fetchDetailRecordsByUploadIds(uploadIds) {
  return fetchRecordsByUploadIds('detail', uploadIds)
}

export async function updateSalesRecord(id, fields) {
  const { recordType, uploadId, createdAt, updatedAt, id: _id, ...safe } = fields
  const ref = doc(db, RECORDS, id)
  await updateDoc(ref, {
    ...safe,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteSalesRecord(id) {
  await deleteDoc(doc(db, RECORDS, id))
}

export async function deleteUploadAndRecords(uploadId) {
  const q = query(collection(db, RECORDS), where('uploadId', '==', uploadId))
  const snap = await getDocs(q)
  for (let i = 0; i < snap.docs.length; i += BATCH_SIZE) {
    const batch = writeBatch(db)
    snap.docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
  await deleteDoc(doc(db, UPLOADS, uploadId))
}
