/**
 * Unsaved record drafts in the viewer's browser (WP-024 follow-up): a safety net when a page is left or crashes before saving.
 * Never sent to the server (saving stays explicit); storage may be unavailable, so every access is guarded.
 */
export type RecordDraft = { data: Record<string, unknown>; savedAt: string }

const PREFIX = "conserfairy.record-draft."

export class RecordDraftStore {
  private readonly key: string

  constructor(slug: string, recordId: string | undefined) {
    this.key = `${PREFIX}${slug}.${recordId ?? "new"}`
  }

  read(): RecordDraft | null {
    try {
      const value = JSON.parse(window.localStorage.getItem(this.key) ?? "null") as RecordDraft | null
      return value && typeof value.data === "object" && typeof value.savedAt === "string" ? value : null
    } catch {
      return null
    }
  }

  write(data: Record<string, unknown>): void {
    try {
      window.localStorage.setItem(this.key, JSON.stringify({ data, savedAt: new Date().toISOString() }))
    } catch {
      // storage full or blocked: no draft, the form still works
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(this.key)
    } catch {
      // nothing stored
    }
  }

  /** Every draft of this browser, e.g. on logout, so the next person on a shared machine never sees them. */
  static clearAll(): void {
    try {
      const keys = Object.keys(window.localStorage).filter((key) => key.startsWith(PREFIX))
      for (const key of keys) window.localStorage.removeItem(key)
    } catch {
      // nothing stored
    }
  }
}
