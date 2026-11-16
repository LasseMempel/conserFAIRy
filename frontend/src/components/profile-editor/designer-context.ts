import { createContext, useContext } from "react"
import type { ReleaseRef, SourceOut } from "@/api/app/types.gen"
import type { FormsDraft } from "@/lib/forms-draft"
import type { LangMap } from "@/lib/lang"
import type { ProfileDraft, ProfileField } from "@/lib/profile-draft"

/** What the cards and the settings panel of the form designer share (WP-022). */
export type DesignerState = {
  slug: string
  /** The data model release the form builds on: its classes can get a class form (WP-156). */
  ontology: ReleaseRef
  /** The class of the class form on screen: what its top-level fields are about (WP-094, WP-156). */
  formClass: string
  /** All class forms of the copy (WP-156); `draft` is the one of `formClass`. */
  forms: FormsDraft
  draft: ProfileDraft
  editable: boolean
  widgets: Record<string, string[]>
  sources: SourceOut[]
  selected: string | null
  select: (key: string | null) => void
  /** Replaces the class form on screen. */
  change: (next: ProfileDraft) => void
  /** Replaces all class forms (adding one, relation modes). */
  changeForms: (next: FormsDraft) => void
  /** Shows another class form. */
  show: (cls: string) => void
  /** Pointer-free label of a field in the UI language, never an IRI. */
  labelOf: (field: ProfileField) => string
  /** Plain class label per language (no codes) and its name in the UI language. */
  classLabel: (cls: string) => LangMap
  className: (cls: string) => string
  /** The error of the last save, shown next to the inputs it is about (WP-158). */
  saveError: unknown
}

export const DesignerContext = createContext<DesignerState | null>(null)

export function useDesigner(): DesignerState {
  const state = useContext(DesignerContext)
  if (!state) throw new Error("useDesigner outside the form designer")
  return state
}
