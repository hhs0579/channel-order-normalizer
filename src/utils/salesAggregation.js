import { parseSalesDate, WEEKDAY_LABELS } from './dateParse.js'
import { getRecordDate } from './recordFilters.js'

export function parseAmount(val) {
  if (val == null || val === '') return 0
  const n = Number(String(val).replace(/,/g, '').replace(/%/g, '').trim())
  return Number.isFinite(n) ? n : 0
}

function emptyBucket() {
  return {
    revenue: 0,
    settlement: 0,
    margin: 0,
    totalCost: 0,
    quantity: 0,
    shippingFee: 0,
    count: 0,
  }
}

/** 상세 거래 1행 → 차트용 지표 */
export function rowMetrics(row) {
  const revenue = parseAmount(row.actualPayment) || parseAmount(row.settlementPrice) || parseAmount(row.revenue)
  const settlement = parseAmount(row.settlementPrice)
  const margin = parseAmount(row.margin)
  const totalCost = parseAmount(row.totalCost)
  const quantity = parseAmount(row.quantity)
  const shippingFee = parseAmount(row.shippingFee)

  return {
    revenue,
    settlement,
    margin,
    totalCost,
    quantity,
    shippingFee,
    marginRate: revenue > 0 ? (margin / revenue) * 100 : 0,
    costRate: revenue > 0 ? (totalCost / revenue) * 100 : 0,
    aov: quantity > 0 ? revenue / quantity : 0,
    revenuePerCost: totalCost > 0 ? revenue / totalCost : 0,
    roi: totalCost > 0 ? (margin / totalCost) * 100 : 0,
  }
}

function addToBucket(bucket, m) {
  bucket.revenue += m.revenue
  bucket.settlement += m.settlement
  bucket.margin += m.margin
  bucket.totalCost += m.totalCost
  bucket.quantity += m.quantity
  bucket.shippingFee += m.shippingFee
  bucket.count += 1
}

/** 합산 후 비율·평균형 지표 재계산 */
export function finalizeBucket(bucket) {
  const r = bucket.revenue
  return {
    ...bucket,
    marginRate: r > 0 ? (bucket.margin / r) * 100 : 0,
    costRate: r > 0 ? (bucket.totalCost / r) * 100 : 0,
    aov: bucket.quantity > 0 ? r / bucket.quantity : 0,
    revenuePerCost: bucket.totalCost > 0 ? r / bucket.totalCost : 0,
    roi: bucket.totalCost > 0 ? (bucket.margin / bucket.totalCost) * 100 : 0,
  }
}

export function getMetricValue(bucket, metricKey) {
  const b = finalizeBucket(bucket)
  return b[metricKey] ?? 0
}

/** 상세 거래 목록에서 필드별 집계 (판매처/상품/옵션 차트용) */
export function aggregateDetailsByChannel(details) {
  const map = new Map()
  for (const row of details) {
    const label = row.channel || ''
    if (!label) continue
    if (!map.has(label)) map.set(label, emptyBucket())
    addToBucket(map.get(label), rowMetrics(row))
  }
  return [...map.entries()]
    .map(([label, bucket]) => ({ label, ...finalizeBucket(bucket) }))
    .sort((a, b) => b.revenue - a.revenue)
}

export function aggregateDetailsByProductOption(details) {
  const map = new Map()
  for (const row of details) {
    const name = row.productName || ''
    if (!name) continue
    const opt = row.option ? ` / ${row.option}` : ''
    const label = `${name}${opt}`
    if (!map.has(label)) map.set(label, emptyBucket())
    addToBucket(map.get(label), rowMetrics(row))
  }
  return [...map.entries()]
    .map(([label, bucket]) => ({ label, ...finalizeBucket(bucket) }))
    .sort((a, b) => b.revenue - a.revenue)
}

/** 일별 집계: 상세 거래 실결제가 기준 */
export function buildDailySummaryFromDetails(details) {
  const map = new Map()

  for (const row of details) {
    const p = parseSalesDate(row.date)
    if (!p) continue

    const key = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
    if (!map.has(key)) {
      map.set(key, { date: row.date, sortTime: p.date.getTime(), ...emptyBucket() })
    }
    addToBucket(map.get(key), rowMetrics(row))
  }

  return [...map.values()]
    .sort((a, b) => a.sortTime - b.sortTime)
    .map((x, i) => {
      const b = finalizeBucket(x)
      return {
        id: `daily-sum-${i}`,
        recordType: 'daily',
        date: x.date,
        sortTime: x.sortTime,
        revenue: String(Math.round(b.revenue)),
        margin: String(Math.round(b.margin)),
        marginRate: b.revenue > 0 ? `${b.marginRate.toFixed(2)}%` : '',
        quantity: String(Math.round(b.quantity)),
        ...b,
        sourceFileName: '상세거래 집계',
      }
    })
}

export function recordHasDate(row) {
  return !!parseSalesDate(getRecordDate(row))
}

/** 년도별 집계 */
export function aggregateByYear(rows) {
  const map = new Map()
  for (const row of rows) {
    const p = parseSalesDate(getRecordDate(row))
    if (!p) continue
    const key = String(p.year)
    if (!map.has(key)) map.set(key, emptyBucket())
    addToBucket(map.get(key), rowMetrics(row))
  }
  return [...map.entries()]
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([label, bucket]) => ({ label: `${label}년`, ...finalizeBucket(bucket) }))
}

/** 월별 집계 */
export function aggregateByMonth(rows, filterYear) {
  const map = new Map()
  for (let m = 1; m <= 12; m++) map.set(m, emptyBucket())

  for (const row of rows) {
    const p = parseSalesDate(getRecordDate(row))
    if (!p) continue
    if (filterYear && String(p.year) !== String(filterYear)) continue
    addToBucket(map.get(p.month), rowMetrics(row))
  }

  return [...map.entries()].map(([m, bucket]) => ({
    label: `${m}월`,
    month: m,
    ...finalizeBucket(bucket),
  }))
}

/** 요일별 집계 */
export function aggregateByWeekday(rows) {
  const map = new Map()
  for (let d = 0; d < 7; d++) map.set(d, emptyBucket())

  for (const row of rows) {
    const p = parseSalesDate(getRecordDate(row))
    if (!p) continue
    addToBucket(map.get(p.dayOfWeek), rowMetrics(row))
  }

  return [...map.entries()].map(([d, bucket]) => ({
    label: WEEKDAY_LABELS[d],
    dayOfWeek: d,
    ...finalizeBucket(bucket),
  }))
}

/** KPI 요약 (상단 카드용) */
export function summarizeKpis(details) {
  const bucket = emptyBucket()
  for (const row of details) addToBucket(bucket, rowMetrics(row))
  return finalizeBucket(bucket)
}
