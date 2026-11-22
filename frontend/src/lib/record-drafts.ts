/**
 * Unsaved record drafts in the viewer's browser (WP-024 follow-up): a safety net when a page is left or crashes before saving.
 * Never sent to the server (saving stays explicit); storage may be unavailable, so every access is guarded.
 *
 * A draft keeps the saved version it was edited on (`base`: data and `updated_at`, ADR-0024 A3), so restoring it after someone
 * else saved is a three-way merge. Drafts of new records, and drafts written before WP-074, have no base.
 */
export type DraftBase = { data: Record<string, unknown>; updatedAt: string }
export type RecordDraft = { data: Record<string, unknown>; base?: DraftBase; savedAt: string }

function isBase(value: unknown): value is DraftBase {
  const base = value as DraftBase | null
  return Boolean(base) && typeof base!.data === "object" && base!.data !== null && typeof base!.updatedAt === "string"
}

const PREFIX = "conserfairy.record-draft."

export class RecordDraftStore {
  private readonly key: string

  /** `key`: the record's address, or `new:<class IRI>` for a new record of that class form (WP-135). */
  constructor(slug: string, key: string) {
    this.key = `${PREFIX}${slug}.${key}`
  }

  read(): RecordDraft | null {
    try {
      const value = JSON.parse(window.localStorage.getItem(this.key) ?? "null") as RecordDraft | null
      if (!value || typeof value.data !== "object" || value.data === null || typeof value.savedAt !== "string")
        return null
      return { data: value.data, savedAt: value.savedAt, ...(isBase(value.base) ? { base: value.base } : {}) }
    } catch {
      return null
    }
  }

  write(data: Record<string, unknown>, base: DraftBase | null): void {
    try {
      const draft: RecordDraft = { data, ...(base ? { base } : {}), savedAt: new Date().toISOString() }
      window.localStorage.setItem(this.key, JSON.stringify(draft))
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
