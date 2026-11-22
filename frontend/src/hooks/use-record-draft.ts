import { useEffect, useMemo, useState } from "react"
import { RecordDraftStore, type DraftBase, type RecordDraft } from "@/lib/record-drafts"

/**
 * The browser draft of a record form (`key`: the address, or `new:<class IRI>` for a new record): offered on open when it differs from the loaded data, then kept in step with the form
 * (debounced) while it is dirty, together with the saved version the form state is based on (`base`, ADR-0024 A3), and cleared
 * when the form is clean, saved or deleted.
 */
export function useRecordDraft(
  slug: string,
  key: string,
  loaded: unknown,
  data: Record<string, unknown>,
  base: DraftBase | null,
  dirty: boolean,
  enabled: boolean
) {
  const store = useMemo(() => new RecordDraftStore(slug, key), [slug, key])
  const [offer, setOffer] = useState<RecordDraft | null>(() => {
    const draft = enabled ? store.read() : null
    return draft && JSON.stringify(draft.data) !== JSON.stringify(loaded ?? {}) ? draft : null
  })
  useEffect(() => {
    if (!enabled || offer) return
    const timer = window.setTimeout(() => (dirty ? store.write(data, base) : store.clear()), 400)
    return () => window.clearTimeout(timer)
  }, [enabled, offer, dirty, data, base, store])
  return {
    offer,
    /** Returns the draft and stops offering it. */
    take: (): RecordDraft => {
      setOffer(null)
      return offer ?? { data: {}, savedAt: "" }
    },
    discard: () => {
      store.clear()
      setOffer(null)
    },
    clear: () => store.clear(),
  }
}
