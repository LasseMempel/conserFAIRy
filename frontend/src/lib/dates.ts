/** ISO calendar dates (`YYYY-MM-DD`) of record date fields, as local dates (no time-zone shift). */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** `YYYY-MM-DD` → local date, or undefined for free text such as "1990er" (Q32). */
export function parseIsoDate(value: string | undefined): Date | undefined {
  const match = value ? ISO_DATE.exec(value) : null
  if (!match) return undefined
  const date = new Date(2000, 0, 1)
  date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]))  // also years below 100 (the Date constructor maps them to 19xx)
  return date.getMonth() === Number(match[2]) - 1 ? date : undefined
}

export function formatIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
