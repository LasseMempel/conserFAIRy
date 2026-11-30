import { useState } from "react"
import type { ProfileOut } from "@/api/app/types.gen"
import { FormsDraft } from "@/lib/forms-draft"

/** The edited copy and the revision it is based on, always set together (ADR-0024 A1). */
type Copy = { forms: FormsDraft; revision: number }

function copyOf(profile: ProfileOut): Copy {
  return { forms: FormsDraft.of(profile), revision: profile.revision }
}

/**
 * The designer's copy of all class forms (WP-156) and what the save bar says about it: unsaved changes, saved, or replaced by a
 * newer revision. `active` is the class form on screen (at first the first page, WP-172); it stays across a refetch and falls back
 * to the first page when the newer copy no longer has it.
 */
export function useDesignerCopy(profile: ProfileOut) {
  const [copy, setCopy] = useState(() => copyOf(profile))
  const [active, setActive] = useState(copy.forms.firstClass)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [refreshed, setRefreshed] = useState(false)
  const [seen, setSeen] = useState(profile.revision)
  // A newer revision from the query (refetch, ADR-0024 A2): a clean copy is replaced with a notice; a changed copy keeps its old
  // revision, so the save answers 409 and the conflict dialog runs.
  if (profile.revision !== seen) {
    setSeen(profile.revision)
    if (profile.revision > copy.revision && !dirty) {
      setCopy(copyOf(profile))
      setRefreshed(true)
    }
  }
  const change = (next: FormsDraft) => {
    setCopy((current) => ({ ...current, forms: next }))
    setDirty(true)
    setSaved(false)
    setRefreshed(false)
  }
  const stored = (forms: FormsDraft, revision: number) => {
    setCopy({ forms, revision })
    setDirty(false)
    setSaved(true)
  }
  const reload = (newer: ProfileOut) => {
    setCopy(copyOf(newer))
    setDirty(false)
  }
  const shown = copy.forms.form(active) ? active : copy.forms.firstClass
  return { copy, active: shown, setActive, dirty, saved, refreshed, change, stored, reload }
}
