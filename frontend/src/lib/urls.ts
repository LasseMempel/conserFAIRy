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

/** Like `safeHttpUrl`, and `mailto:` addresses too (links in texts written for an instance, such as the privacy notice). */
export function safeLinkUrl(value: string | null | undefined): string | null {
  const http = safeHttpUrl(value)
  if (http || !value) return http
  try {
    const url = new URL(value)
    return url.protocol === "mailto:" && url.pathname ? url.href : null
  } catch {
    return null
  }
}

/** The local part of a URI for compact display (`…/cidoc-crm/E22_Human-Made_Object` → `E22_Human-Made_Object`). */
export function shortUri(uri: string): string {
  const local = uri
    .replace(/[/#]+$/, "")
    .split(/[/#]/)
    .pop()
  return local || uri
}
