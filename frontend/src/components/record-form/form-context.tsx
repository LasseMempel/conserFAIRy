import { createContext, useContext } from "react"
import type { Json, Path } from "@/components/record-form/schema"
import type { VisibilityContext } from "@/components/record-form/visibility"

/** A stored conformance issue of the record (backend `RecordValidator`; `message` is an i18n key). */
export type StoredIssue = { path: string; level: "warning" | "info"; code: string; message: string }

export type FormState = VisibilityContext & {
  data: Json
  set: (path: Path, value: Json) => void
  readOnly: boolean
  /** Missing mandatory/recommended values by pointer (live, from the conformance schema). */
  missing: ReadonlySet<string>
  /** Stored issues by pointer (from the last save). */
  issues: ReadonlyMap<string, StoredIssue[]>
  /** Containers whose hidden fields the user expanded ("show N more"). */
  expanded: ReadonlySet<string>
  toggleExpanded: (at: string) => void
  /** Drill-down beyond inline level 3 (ADR-0022). */
  focus: (path: Path) => void
  slug: string
}

export const FormContext = createContext<FormState | null>(null)

export function useFormState(): FormState {
  const state = useContext(FormContext)
  if (!state) throw new Error("record form fields must be rendered inside RecordForm")
  return state
}
