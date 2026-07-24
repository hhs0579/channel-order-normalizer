const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']

function fromYmd(year, month, day) {
  const date = new Date(year, month - 1, day)
  if (isNaN(date.getTime())) return null
  return {
    year,
    month,
    day,
    dayOfWeek: date.getDay(),
    weekdayLabel: WEEKDAY_LABELS[date.getDay()],
    date,
  }
}

/** "2026. 3. 3" 등 매출 리포트 날짜 문자열 파싱 */
export function parseSalesDate(str) {
  if (str == null || str === '') return null
  const s = String(str).trim()

  const dotted = s.match(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]?\s*(\d{1,2})/)
  if (dotted) {
    return fromYmd(parseInt(dotted[1], 10), parseInt(dotted[2], 10), parseInt(dotted[3], 10))
  }

  const compact = s.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (compact) {
    return fromYmd(parseInt(compact[1], 10), parseInt(compact[2], 10), parseInt(compact[3], 10))
  }

  const m = s.match(/(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})/)
  if (!m) return null
  return fromYmd(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10))
}

export function getWeekdayLabel(dayOfWeek) {
  return WEEKDAY_LABELS[dayOfWeek] ?? ''
}

export { WEEKDAY_LABELS }
