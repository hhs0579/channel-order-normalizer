import { parseAmount } from './salesAggregation.js'

/** 천 단위 콤마 표시 대상 */
export const AMOUNT_KEYS = new Set([
  'actualPayment',
  'shippingFee',
  'settlementPrice',
  'unitCost',
  'totalCost',
  'margin',
  'revenue',
  'quantity',
  'saleAmount',
  'discountAmount',
  'commission',
  'settlementAmount',
])

export const PERCENT_KEYS = new Set(['marginRate', 'channelFee'])

export function isNumericColumn(key) {
  return AMOUNT_KEYS.has(key) || PERCENT_KEYS.has(key)
}

/** 숫자 → 1,234,567 (소수 없음) */
export function formatNumber(n, decimals = 0) {
  if (!Number.isFinite(n)) return ''
  return n.toLocaleString('ko-KR', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  })
}

/** 표·미리보기 셀 표시용 */
export function formatCellValue(key, value) {
  if (value == null || value === '') return ''

  const s = String(value).trim()

  if (PERCENT_KEYS.has(key)) {
    if (s.includes('%')) return s
    const n = parseAmount(s)
    if (Number.isFinite(n) && /[\d]/.test(s)) return `${formatNumber(n, n % 1 ? 2 : 0)}%`
    return s
  }

  if (AMOUNT_KEYS.has(key)) {
    const n = parseAmount(s)
    if (!Number.isFinite(n)) return s
    if (n === 0 && !/^0/.test(s) && s !== '0') return s
    const decimals = key === 'quantity' ? 0 : 0
    return formatNumber(n, decimals)
  }

  return s
}
