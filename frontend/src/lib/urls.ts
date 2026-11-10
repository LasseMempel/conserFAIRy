/** ADR-0018: only http(s) URIs from user-supplied data become links; everything else (javascript:, data:, …) is shown as text. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null
  } catch {
    return null
  }
}
