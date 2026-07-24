<script setup>
import { ref, computed, onMounted } from 'vue'
import ExcelUpload from './ExcelUpload.vue'
import SalesRecordEditModal from './SalesRecordEditModal.vue'
import SalesCharts from './SalesCharts.vue'
import { readSalesReportFile } from '../utils/salesReportParser'
import { RECORD_TYPES } from '../constants/salesColumns'
import { CHART_METRIC_OPTIONS } from '../constants/chartMetrics.js'
import { WEEKDAY_LABELS } from '../utils/dateParse.js'
import { applyRecordFilters, collectYears } from '../utils/recordFilters.js'
import { parseAmount, buildDailySummaryFromDetails } from '../utils/salesAggregation.js'
import { formatCellValue, isNumericColumn } from '../utils/formatDisplay.js'
import { sortRecordsForTab } from '../utils/recordSort.js'
import {
  saveSalesReportUpload,
  fetchSalesRecords,
  fetchUploads,
  updateSalesRecord,
  deleteSalesRecord,
  deleteUploadAndRecords,
} from '../services/firestoreSales'
import { downloadMergedSalesReport, mergedFileName, dateRangeLabel } from '../utils/salesReportExporter.js'

const activeTab = ref('detail')
const records = ref([])
const detailRecords = ref([])
const dailyRecords = ref([])
const channelRecords = ref([])
const productRecords = ref([])
const productOptionRecords = ref([])
const uploads = ref([])
const selectedUploadIds = ref([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const success = ref('')

const filters = ref({
  year: '',
  month: '',
  dayOfWeek: '',
  date: '',
  channel: '',
  brand: '',
  productName: '',
  option: '',
})

const chartMetric = ref('revenue')

const editOpen = ref(false)
const editingRecord = ref(null)

const currentType = computed(() => RECORD_TYPES[activeTab.value])
const columns = computed(() => currentType.value?.columns || [])

const availableYears = computed(() =>
  collectYears([...detailRecords.value, ...dailyRecords.value, ...records.value]),
)

const monthOptions = computed(() =>
  Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}월` })),
)

const weekdayOptions = WEEKDAY_LABELS.map((label, i) => ({ value: String(i), label: `${label}요일` }))

function applyUploadScope(list) {
  if (!selectedUploadIds.value.length) return list
  const set = new Set(selectedUploadIds.value)
  return list.filter((r) => set.has(r.uploadId))
}

const scopedDetailRecords = computed(() => applyUploadScope(detailRecords.value))

const mergeSelectionLabel = computed(() => {
  if (!selectedUploadIds.value.length) return ''
  const names = uploads.value
    .filter((u) => selectedUploadIds.value.includes(u.id))
    .map((u) => u.fileName)
  return names.join(', ')
})

const isMergeActive = computed(() => selectedUploadIds.value.length > 0)

/** 표·차트 공통: 상세 거래 */
const filteredDetailForCharts = computed(() =>
  applyRecordFilters(scopedDetailRecords.value, 'detail', filters.value),
)

/** 일별 집계 = 상세거래 실결제가를 날짜별 합산 (엑셀 옆 집계표와 숫자가 다를 수 있음) */
const dailyFromDetails = computed(() =>
  buildDailySummaryFromDetails(applyRecordFilters(scopedDetailRecords.value, 'detail', filters.value)),
)

const recordsForActiveTab = computed(() => {
  if (activeTab.value === 'daily') return dailyFromDetails.value
  if (activeTab.value === 'detail') return scopedDetailRecords.value
  return applyUploadScope(records.value)
})

const filteredRecords = computed(() => {
  const base = recordsForActiveTab.value
  if (activeTab.value === 'daily') {
    const dateQ = filters.value.date
    if (!dateQ) return base
    return base.filter((r) => String(r.date || '').includes(dateQ))
  }
  return applyRecordFilters(base, activeTab.value, filters.value)
})

const sortedFilteredRecords = computed(() =>
  sortRecordsForTab(filteredRecords.value, activeTab.value),
)

function fallbackSummariesFromDetails(type, details) {
  const buckets = new Map()
  for (const row of details) {
    const revenue = parseAmount(row.settlementPrice) || parseAmount(row.actualPayment)
    const margin = parseAmount(row.margin)
    const quantity = parseAmount(row.quantity)

    let key = ''
    let seed = null
    if (type === 'daily') {
      continue
    } else if (type === 'channel') {
      key = row.channel || ''
      if (!key) continue
      seed = { channel: key, revenue: 0, margin: 0, quantity: 0, marginRate: '' }
    } else if (type === 'product') {
      key = row.productName || ''
      if (!key) continue
      seed = { productName: key, revenue: 0, margin: 0, quantity: 0, marginRate: '' }
    } else if (type === 'productOption') {
      const p = row.productName || ''
      const o = row.option || ''
      key = `${p}__${o}`
      if (!p) continue
      seed = { productName: p, option: o, quantity: 0 }
    } else {
      continue
    }

    if (!buckets.has(key)) buckets.set(key, seed)
    const agg = buckets.get(key)
    agg.quantity += quantity
    if ('revenue' in agg) agg.revenue += revenue
    if ('margin' in agg) agg.margin += margin
  }

  return [...buckets.values()].map((x, i) => {
    const marginRate =
      x.revenue > 0 ? `${((x.margin / x.revenue) * 100).toFixed(2)}%` : x.marginRate || ''
    return {
      id: `fallback-${type}-${i}`,
      recordType: type,
      ...x,
      marginRate,
      quantity: String(Math.round(x.quantity ?? 0)),
      revenue: x.revenue != null ? String(Math.round(x.revenue)) : undefined,
      margin: x.margin != null ? String(Math.round(x.margin)) : undefined,
      sourceFileName: '상세거래 집계(임시)',
    }
  })
}

async function loadDetailCache() {
  try {
    detailRecords.value = await fetchSalesRecords('detail')
  } catch {
    detailRecords.value = []
  }
}

async function loadDailyCache() {
  try {
    dailyRecords.value = await fetchSalesRecords('daily')
  } catch {
    dailyRecords.value = []
  }
}

async function loadChannelCache() {
  try {
    channelRecords.value = await fetchSalesRecords('channel')
  } catch {
    channelRecords.value = []
  }
}

async function loadProductCache() {
  try {
    productRecords.value = await fetchSalesRecords('product')
  } catch {
    productRecords.value = []
  }
}

async function loadProductOptionCache() {
  try {
    productOptionRecords.value = await fetchSalesRecords('productOption')
  } catch {
    productOptionRecords.value = []
  }
}

async function loadRecords() {
  loading.value = true
  error.value = ''
  try {
    const fetched = await fetchSalesRecords(activeTab.value)
    records.value = fetched
    if (activeTab.value === 'detail') {
      detailRecords.value = records.value
    } else if (!fetched.length && detailRecords.value.length) {
      // 요약 탭 데이터가 저장되지 않은 기존 업로드를 위해 상세에서 즉시 집계해 표시
      records.value = fallbackSummariesFromDetails(activeTab.value, detailRecords.value)
    }
  } catch (e) {
    error.value = `데이터 불러오기 실패: ${e.message}`
    records.value = []
  } finally {
    loading.value = false
  }
}

async function loadUploads() {
  try {
    uploads.value = await fetchUploads()
  } catch {
    uploads.value = []
  }
}

async function refreshAll() {
  await Promise.all([
    loadDetailCache(),
    loadDailyCache(),
    loadChannelCache(),
    loadProductCache(),
    loadProductOptionCache(),
  ])
  await loadRecords()
}

const visualDailyRecords = computed(() => dailyFromDetails.value)

async function onFilesSelected(fileList) {
  saving.value = true
  error.value = ''
  success.value = ''
  try {
    let total = 0
    for (const file of fileList) {
      const { fileName, parsed } = await readSalesReportFile(file)
      const { count } = await saveSalesReportUpload({ fileName, parsed })
      total += count
    }
    success.value = `${fileList.length}개 파일, 총 ${total}건을 Firestore에 저장했습니다.`
    await loadUploads()
    await refreshAll()
  } catch (e) {
    error.value = `업로드 실패: ${e.message}`
  } finally {
    saving.value = false
  }
}

async function switchTab(type) {
  activeTab.value = type
  await loadRecords()
}

function openEdit(row) {
  editingRecord.value = { ...row }
  editOpen.value = true
}

async function onSaveEdit({ id, fields }) {
  saving.value = true
  error.value = ''
  try {
    await updateSalesRecord(id, fields)
    editOpen.value = false
    success.value = '수정되었습니다.'
    await refreshAll()
  } catch (e) {
    error.value = `수정 실패: ${e.message}`
  } finally {
    saving.value = false
  }
}

async function onDelete(row) {
  if (!confirm('이 행을 삭제할까요?')) return
  saving.value = true
  error.value = ''
  try {
    await deleteSalesRecord(row.id)
    success.value = '삭제되었습니다.'
    await loadUploads()
    await refreshAll()
  } catch (e) {
    error.value = `삭제 실패: ${e.message}`
  } finally {
    saving.value = false
  }
}

function clearUploadSelection() {
  selectedUploadIds.value = []
}

function toggleUploadSelection(id) {
  const i = selectedUploadIds.value.indexOf(id)
  if (i >= 0) selectedUploadIds.value = selectedUploadIds.value.filter((x) => x !== id)
  else selectedUploadIds.value = [...selectedUploadIds.value, id]
}

function selectAllUploads() {
  selectedUploadIds.value = uploads.value.map((u) => u.id)
}

function downloadMergedExcel() {
  if (selectedUploadIds.value.length < 2) {
    error.value = '통합할 업로드를 2개 이상 선택하세요.'
    return
  }
  const details = applyRecordFilters(scopedDetailRecords.value, 'detail', {
    year: '',
    month: '',
    dayOfWeek: '',
    date: '',
    channel: '',
    brand: '',
    productName: '',
    option: '',
  })
  if (!details.length) {
    error.value = '통합할 상세 거래 데이터가 없습니다.'
    return
  }
  const selected = uploads.value.filter((u) => selectedUploadIds.value.includes(u.id))
  const fileName = mergedFileName(selected)
  downloadMergedSalesReport(details, fileName)
  success.value = `${selected.length}개 파일 통합 엑셀을 다운로드했습니다. (${dateRangeLabel(details) || '기간 미상'})`
  error.value = ''
}

async function onDeleteUpload(upload) {
  if (!confirm(`「${upload.fileName}」 업로드(${upload.totalCount}건)를 모두 삭제할까요?`)) return
  saving.value = true
  error.value = ''
  try {
    await deleteUploadAndRecords(upload.id)
    selectedUploadIds.value = selectedUploadIds.value.filter((id) => id !== upload.id)
    success.value = '업로드 배치가 삭제되었습니다.'
    await loadUploads()
    await refreshAll()
  } catch (e) {
    error.value = `배치 삭제 실패: ${e.message}`
  } finally {
    saving.value = false
  }
}

function clearFilters() {
  filters.value = {
    year: '',
    month: '',
    dayOfWeek: '',
    date: '',
    channel: '',
    brand: '',
    productName: '',
    option: '',
  }
}

onMounted(async () => {
  await loadUploads()
  await refreshAll()
})
</script>

<template>
  <section class="card">
    <h2 class="card-title"><span class="step-badge">DB</span> 매출 엑셀 → Firestore</h2>
    <p class="standard-ref">
      날짜·판매처·브랜드·상품명… 상세 표와 옆 집계 표(일별/판매처/상품)가 포함된 매출 리포트 엑셀을 업로드하면
      Firestore에 저장됩니다.
    </p>
    <ExcelUpload :disabled="saving" @files-selected="onFilesSelected" />
    <p v-if="saving" class="standard-ref">저장 중… (행이 많으면 시간이 걸릴 수 있습니다)</p>
    <p v-if="success" class="success-msg">{{ success }}</p>
    <p v-if="error" class="error-msg">{{ error }}</p>
  </section>

  <section v-if="uploads.length" class="card">
    <h2 class="card-title">업로드 이력 · 통합</h2>
    <p class="standard-ref">
      3월·4월 등 여러 매출 엑셀을 체크하면 아래 표·그래프에 <strong>통합 데이터</strong>만 표시됩니다.
      「통합 엑셀 다운로드」로 원본 형식 파일을 받을 수 있습니다.
    </p>
    <div class="merge-actions">
      <button type="button" class="btn btn-outline btn-sm" @click="selectAllUploads">전체 선택</button>
      <button type="button" class="btn btn-outline btn-sm" @click="clearUploadSelection">선택 해제</button>
      <button
        type="button"
        class="btn btn-primary btn-sm"
        :disabled="selectedUploadIds.length < 2"
        @click="downloadMergedExcel"
      >
        통합 엑셀 다운로드 ({{ selectedUploadIds.length }}개)
      </button>
    </div>
    <p v-if="isMergeActive" class="merge-banner">
      통합 보기 중: <strong>{{ mergeSelectionLabel }}</strong> · 상세
      {{ scopedDetailRecords.length }}건
    </p>
    <ul class="file-list">
      <li v-for="u in uploads" :key="u.id" class="file-item">
        <label class="upload-check">
          <input
            type="checkbox"
            :checked="selectedUploadIds.includes(u.id)"
            @change="toggleUploadSelection(u.id)"
          />
        </label>
        <span class="name">{{ u.fileName }}</span>
        <span class="tag tag-ok">상세 {{ u.detailCount }}건</span>
        <span class="tag">총 {{ u.totalCount }}건</span>
        <button type="button" class="btn btn-outline btn-sm danger-text" :disabled="saving" @click="onDeleteUpload(u)">
          배치 삭제
        </button>
      </li>
    </ul>
  </section>

  <section class="card">
    <h2 class="card-title">저장된 데이터</h2>

    <div class="filter-bar period-filters">
      <select v-model="filters.year">
        <option value="">전체 연도</option>
        <option v-for="y in availableYears" :key="y" :value="String(y)">{{ y }}년</option>
      </select>
      <select v-model="filters.month">
        <option value="">전체 월</option>
        <option v-for="m in monthOptions" :key="m.value" :value="m.value">{{ m.label }}</option>
      </select>
      <select v-model="filters.dayOfWeek">
        <option value="">전체 요일</option>
        <option v-for="w in weekdayOptions" :key="w.value" :value="w.value">{{ w.label }}</option>
      </select>
      <select v-model="chartMetric" class="metric-select">
        <option v-for="opt in CHART_METRIC_OPTIONS" :key="opt.key" :value="opt.key">
          차트: {{ opt.label }}
        </option>
      </select>
      <button type="button" class="btn btn-outline btn-sm" @click="clearFilters">필터 초기화</button>
    </div>
    <p class="standard-ref">
      <strong>일별·상세</strong>: <code>date</code>로 기간 필터 ·
      <strong>판매처/상품</strong>: 날짜 없는 집계 행은 기간 필터 시에도 표시 ·
      <code>contextDate</code>만 있는 데이터는 자동으로 <code>date</code>로 읽습니다
    </p>

    <div class="tab-bar">
      <button
        v-for="(meta, key) in RECORD_TYPES"
        :key="key"
        type="button"
        class="tab"
        :class="{ active: activeTab === key }"
        @click="switchTab(key)"
      >
        {{ meta.label }}
      </button>
    </div>

    <div v-if="activeTab === 'detail'" class="filter-bar tab-filters">
      <input v-model="filters.date" type="text" placeholder="날짜 검색" />
      <input v-model="filters.channel" type="text" placeholder="판매처" />
      <input v-model="filters.brand" type="text" placeholder="브랜드" />
      <input v-model="filters.productName" type="text" placeholder="상품명" />
    </div>
    <div v-else-if="activeTab === 'daily'" class="filter-bar tab-filters">
      <input v-model="filters.date" type="text" placeholder="날짜 검색" />
    </div>
    <div v-else-if="activeTab === 'channel'" class="filter-bar tab-filters">
      <input v-model="filters.channel" type="text" placeholder="판매처 검색" />
    </div>
    <div v-else-if="activeTab === 'product'" class="filter-bar tab-filters">
      <input v-model="filters.productName" type="text" placeholder="상품명 검색" />
    </div>
    <div v-else-if="activeTab === 'productOption'" class="filter-bar tab-filters">
      <input v-model="filters.productName" type="text" placeholder="상품명 검색" />
      <input v-model="filters.option" type="text" placeholder="옵션 검색" />
    </div>

    <div class="stats">
      <span
        >표시 <strong>{{ sortedFilteredRecords.length }}</strong> / 전체
        <strong>{{ recordsForActiveTab.length }}</strong>건</span
      >
      <button type="button" class="btn btn-outline btn-sm" :disabled="loading" @click="refreshAll">새로고침</button>
    </div>

    <div v-if="loading" class="empty">불러오는 중…</div>
    <div v-else-if="!sortedFilteredRecords.length" class="empty">데이터가 없습니다. 엑셀을 업로드하세요.</div>
    <div v-else class="table-wrap table-wrap-tall">
      <table>
        <thead>
          <tr>
            <th
              v-for="col in columns"
              :key="col.key"
              :class="{ 'cell-num': isNumericColumn(col.key) }"
            >
              {{ col.label }}
            </th>
            <th class="col-actions">관리</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in sortedFilteredRecords" :key="row.id">
            <td
              v-for="col in columns"
              :key="col.key"
              :class="{ 'cell-num': isNumericColumn(col.key) }"
            >
              {{ formatCellValue(col.key, row[col.key]) }}
            </td>
            <td class="col-actions">
              <button type="button" class="btn btn-outline btn-sm" @click="openEdit(row)">수정</button>
              <button type="button" class="btn btn-outline btn-sm danger-text" @click="onDelete(row)">삭제</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section v-if="!loading && (detailRecords.length || uploads.length)" class="card">
    <h2 class="card-title">시각화</h2>
    <p class="standard-ref">
      상세 거래 기준 · <strong>일별 집계</strong>는 실결제가 합계 · 위에서 고른 기간·차트 지표가 그래프에도 적용됩니다.
    </p>
    <div class="stats">
      <span
        >차트 대상 <strong>{{ filteredDetailForCharts.length }}</strong>건 / 상세
        {{ scopedDetailRecords.length }}건<span v-if="isMergeActive"> (통합)</span></span
      >
    </div>
    <SalesCharts
      :records="filteredDetailForCharts"
      :filter-year="filters.year"
      :metric="chartMetric"
      :daily-records="visualDailyRecords"
    />
  </section>

  <SalesRecordEditModal
    :open="editOpen"
    :columns="columns"
    :record="editingRecord"
    @close="editOpen = false"
    @save="onSaveEdit"
  />
</template>

<style scoped>
.tab-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.tab {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  cursor: pointer;
  font-size: 0.8125rem;
}

.tab.active {
  background: var(--primary);
  color: #fff;
  border-color: var(--primary);
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.period-filters select {
  min-width: 130px;
}

.metric-select {
  min-width: 140px;
}

.filter-bar input {
  min-width: 120px;
  flex: 1;
}

.table-wrap-tall {
  max-height: 520px;
}

.cell-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.col-actions {
  white-space: nowrap;
}

.btn-sm {
  padding: 4px 10px;
  font-size: 0.75rem;
}

.danger-text {
  color: var(--danger);
}

.success-msg {
  color: var(--success);
  margin-top: 12px;
  font-size: 0.875rem;
}

.error-msg {
  color: var(--danger);
  margin-top: 12px;
  font-size: 0.875rem;
}

.merge-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.merge-banner {
  margin: 0 0 12px;
  padding: 10px 12px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 8px;
  font-size: 0.875rem;
  color: var(--text);
}

.upload-check {
  display: flex;
  align-items: center;
  cursor: pointer;
}

.upload-check input {
  width: 16px;
  height: 16px;
  cursor: pointer;
}
</style>
