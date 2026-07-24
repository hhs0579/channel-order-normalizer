import { parseSalesDate } from './dateParse.js'

/** Firestore에 contextDate만 있는 구 데이터 호환 */
export function normalizeRecord(row) {
  if (!row) return row
  if (!row.date && row.contextDate) {
    return { ...row, date: row.contextDate }
  }
  return row
}

export function getRecordDate(row) {
  const r = normalizeRecord(row)
  return r.date || r.contextDate || ''
}

/** 판매처/상품 집계표는 행마다 날짜가 없을 수 있음 → 날짜 없으면 기간 필터에서 제외하지 않음 */
const SUMMARY_TABS = new Set(['channel', 'product', 'productOption'])

export function matchPeriodFilter(row, { year, month, dayOfWeek }, tab = 'detail') {
  const parsed = parseSalesDate(getRecordDate(row))

  if (!parsed) {
    if (SUMMARY_TABS.has(tab)) return true
    return !year && !month && dayOfWeek === ''
  }

  if (year && String(parsed.year) !== String(year)) return false
  if (month && String(parsed.month) !== String(month)) return false
  if (dayOfWeek !== '' && String(parsed.dayOfWeek) !== String(dayOfWeek)) return false
  return true
}

export function collectYears(rows) {
  const set = new Set()
  for (const row of rows) {
    const p = parseSalesDate(getRecordDate(row))
    if (p) set.add(p.year)
  }
  return [...set].sort((a, b) => b - a)
}

function includesField(row, field, query) {
  if (!query) return true
  const val = row[field]
  if (val == null || val === '') return false
  return String(val).includes(query)
}

export function applyRecordFilters(list, tab, filters) {
  let result = list.map(normalizeRecord)

  const hasPeriod = filters.year || filters.month || filters.dayOfWeek !== ''
  if (hasPeriod) {
    result = result.filter((r) =>
      matchPeriodFilter(
        r,
        {
          year: filters.year,
          month: filters.month,
          dayOfWeek: filters.dayOfWeek,
        },
        tab,
      ),
    )
  }

  switch (tab) {
    case 'detail':
      result = result.filter((r) => includesField(r, 'date', filters.date))
      result = result.filter((r) => includesField(r, 'channel', filters.channel))
      result = result.filter((r) => includesField(r, 'brand', filters.brand))
      result = result.filter((r) => includesField(r, 'productName', filters.productName))
      break
    case 'daily':
      result = result.filter((r) => includesField(r, 'date', filters.date))
      break
    case 'channel':
      result = result.filter((r) => includesField(r, 'channel', filters.channel))
      break
    case 'product':
      result = result.filter((r) => includesField(r, 'productName', filters.productName))
      break
    case 'productOption':
      result = result.filter((r) => includesField(r, 'productName', filters.productName))
      result = result.filter((r) => includesField(r, 'option', filters.option))
      break
    default:
      break
  }

  return result
}
