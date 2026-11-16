import { createContext, useContext } from "react"
import type { SourceOut } from "@/api/app/types.gen"
import type { ProfileDraft, ProfileField } from "@/lib/profile-draft"

/** What the cards and the settings panel of the form designer share (WP-022). */
export type DesignerState = {
  slug: string
  /** The class the form describes: what top-level fields are about (WP-094). */
  formClass: string
  draft: ProfileDraft
  editable: boolean
  widgets: Record<string, string[]>
  sources: SourceOut[]
  selected: string | null
  select: (key: string | null) => void
  change: (next: ProfileDraft) => void
  /** Pointer-free label of a field in the UI language, never an IRI. */
  labelOf: (field: ProfileField) => string
}

export const DesignerContext = createContext<DesignerState | null>(null)

export function useDesigner(): DesignerState {
  const state = useContext(DesignerContext)
  if (!state) throw new Error("useDesigner outside the form designer")
  return state
}
