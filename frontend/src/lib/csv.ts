/** Cells a spreadsheet would run as a formula start with one of these; such cells get a leading `'` (encode on output, ADR-0018). */
const FORMULA_START = /^[=+\-@\t\r]/

function cell(value: string): string {
  const text = FORMULA_START.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** Rows as CSV (RFC 4180: comma, CRLF, quotes doubled inside quoted cells). */
export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
}

/** Hands a text built in the browser to the viewer as a file download; nothing is sent to the server. */
export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
