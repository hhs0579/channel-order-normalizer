/** 매출 리포트 엑셀 — 상세(거래) 행 컬럼 */
export const DETAIL_COLUMNS = [
  { key: 'date', label: '날짜' },
  { key: 'channel', label: '판매처' },
  { key: 'brand', label: '브랜드' },
  { key: 'productName', label: '상품명' },
  { key: 'option', label: '옵션' },
  { key: 'quantity', label: '수량' },
  { key: 'actualPayment', label: '실결제가' },
  { key: 'shippingFee', label: '배송비' },
  { key: 'channelFee', label: '채널 수수료' },
  { key: 'settlementPrice', label: '정산가' },
  { key: 'unitCost', label: '원가' },
  { key: 'totalCost', label: '총 원가' },
  { key: 'margin', label: '마진' },
  { key: 'marginRate', label: '마진율' },
]

export const RECORD_TYPES = {
  detail: { label: '상세 거래', columns: DETAIL_COLUMNS },
  daily: {
    label: '일별 집계',
    columns: [
      { key: 'date', label: '날짜' },
      { key: 'revenue', label: '매출(실결제가 합계)' },
      { key: 'margin', label: '마진' },
      { key: 'marginRate', label: '마진율' },
    ],
  },
  channel: {
    label: '판매처별',
    columns: [
      { key: 'date', label: '날짜' },
      { key: 'channel', label: '판매처' },
      { key: 'revenue', label: '매출' },
      { key: 'margin', label: '마진' },
      { key: 'marginRate', label: '마진율' },
    ],
  },
  product: {
    label: '상품별',
    columns: [
      { key: 'date', label: '날짜' },
      { key: 'productName', label: '상품명' },
      { key: 'revenue', label: '매출' },
      { key: 'quantity', label: '수량' },
      { key: 'marginRate', label: '마진율' },
    ],
  },
  productOption: {
    label: '상품·옵션별',
    columns: [
      { key: 'date', label: '날짜' },
      { key: 'productName', label: '상품명' },
      { key: 'option', label: '옵션' },
      { key: 'quantity', label: '수량' },
    ],
  },
}

export const DETAIL_FILTER_FIELDS = [
  { key: 'date', label: '날짜' },
  { key: 'channel', label: '판매처' },
  { key: 'brand', label: '브랜드' },
  { key: 'productName', label: '상품명' },
]
