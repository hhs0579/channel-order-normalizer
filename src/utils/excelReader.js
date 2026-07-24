import * as XLSX from 'xlsx'

/**
 * 엑셀 파일을 읽어 첫 시트의 헤더·행 데이터 반환
 */
export function readExcelFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result)
        const workbook = XLSX.read(data, { type: 'array', cellDates: true })
        const sheetName = workbook.SheetNames[0]
        const sheet = workbook.Sheets[sheetName]
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false })
        const headers =
          rows.length > 0
            ? Object.keys(rows[0])
            : (XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0] || [])
        resolve({
          fileName: file.name,
          sheetName,
          headers: headers.filter((h) => h !== ''),
          rows,
        })
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}
