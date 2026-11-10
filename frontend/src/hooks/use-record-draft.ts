import { useEffect, useMemo, useState } from "react"
import { RecordDraftStore, type RecordDraft } from "@/lib/record-drafts"

/**
 * The browser draft of a record form: offered on open when it differs from the loaded data, then kept in step with the form
 * (debounced) while it is dirty, and cleared when the form is clean, saved or deleted.
 */
export function useRecordDraft(slug: string, recordId: string | undefined, loaded: unknown, data: Record<string, unknown>,
  dirty: boolean, enabled: boolean) {
  const store = useMemo(() => new RecordDraftStore(slug, recordId), [slug, recordId])
  const [offer, setOffer] = useState<RecordDraft | null>(() => {
    const draft = enabled ? store.read() : null
    return draft && JSON.stringify(draft.data) !== JSON.stringify(loaded ?? {}) ? draft : null
  })
  useEffect(() => {
    if (!enabled || offer) return
    const timer = window.setTimeout(() => (dirty ? store.write(data) : store.clear()), 400)
    return () => window.clearTimeout(timer)
  }, [enabled, offer, dirty, data, store])
  return {
    offer,
    /** Returns the draft data and stops offering it. */
    take: () => { setOffer(null); return offer?.data ?? {} },
    discard: () => { store.clear(); setOffer(null) },
    clear: () => store.clear(),
  }
}
