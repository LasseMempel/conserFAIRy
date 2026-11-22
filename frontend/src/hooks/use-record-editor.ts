import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import type { PinnedClassForm, ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import type { Json, JsonObject, Schema } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import { useRecordDraft } from "@/hooks/use-record-draft"
import { staleCurrent, useRecordMutations, type RecordSchemas } from "@/hooks/use-records"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { errorCode } from "@/lib/api-errors"
import { mergeRecords, resolveConflicts, type MergeResult } from "@/lib/record-merge"
import { canEdit } from "@/lib/roles"

/** The saved version the form state is based on. */
type Base = { data: JsonObject; updatedAt: string | null; issues: RecordOut["issues"] }

/** "Saved" or "merged"; a new record moves to its own address after the first save, and the confirmation comes along in the
 * navigation state. */
function useSavedNotice() {
  const navigate = useNavigate()
  const location = useLocation()
  const justCreated = (location.state as { saved?: boolean } | null)?.saved
  const [notice, setNotice] = useState<"saved" | "merged" | null>(justCreated ? "saved" : null)
  useEffect(() => {
    // shown once: a reload must not confirm again
    if (justCreated) navigate(location.pathname, { replace: true, state: null })
  }, [justCreated, location.pathname, navigate])
  return [notice, setNotice] as const
}

/** Three-way merge of the form with a newer saved version (WP-024 D7): applied at once, or after the user resolved its conflicts. */
function useMerge(structure: Schema, apply: (merged: JsonObject, theirs: Base) => void) {
  const [conflict, setConflict] = useState<{ result: MergeResult; theirs: Base } | null>(null)
  const accept = (merged: JsonObject, theirs: Base) => {
    setConflict(null)
    apply(merged, theirs)
  }
  const merge = (from: JsonObject, mine: JsonObject, theirs: Base) => {
    const result = mergeRecords(from, mine, theirs.data, structure)
    if (result.conflicts.length) setConflict({ result, theirs })
    else accept(result.merged, theirs)
  }
  const resolve = (takeTheirs: Set<string>) => {
    if (conflict) accept(resolveConflicts(conflict.result, takeTheirs), conflict.theirs)
  }
  return { conflict: conflict?.result.conflicts ?? null, merge, resolve }
}

/** The form data (a new record starts with `initial`), the saved version it is based on and the notice about the last save or
 * merge. */
function useRecordState(record: RecordOut | null, initial: JsonObject) {
  const [base, setBase] = useState<Base>({
    data: record?.data ?? {},
    updatedAt: record?.updated_at ?? null,
    issues: record?.issues ?? [],
  })
  const [raw, setRaw] = useState<Json>(record?.data ?? initial)
  const [notice, setNotice] = useSavedNotice()
  /** The form now shows `data`, based on the saved version `next`. */
  const rebase = (next: Base, data: JsonObject, outcome: "saved" | "merged") => {
    setBase(next)
    setRaw(data)
    setNotice(outcome)
  }
  const change = (next: Json) => {
    setRaw(next)
    setNotice(null)
  }
  return { base, raw, setRaw, notice, setNotice, rebase, change }
}

/** The refusals of a typed code (ADR-0031 § 1), shown next to the code input instead of the form's alert. */
const CODE_ERRORS = new Set(["resource.exists", "resource.notation_invalid"])

/**
 * Create (with the typed `notation`, empty = generated), or update under the optimistic lock: a 409 hands the newer saved version
 * to `stale` instead of showing an error.
 */
function useRecordSave(
  slug: string,
  cls: string | undefined,
  record: RecordOut | null,
  updatedAt: string | null,
  on: { saved: (result: RecordOut) => void; stale: (current: Base) => void }
) {
  const { create, update } = useRecordMutations(slug)
  const failed = (error: unknown) => {
    const current = staleCurrent(error)
    if (current) on.stale({ data: current.data, updatedAt: current.updated_at, issues: [] })
  }
  const save = (data: JsonObject, notation: string) => {
    if (!record) create.mutate({ data, cls, notation: notation.trim() }, { onSuccess: on.saved })
    else update.mutate({ id: record.id, data, updatedAt: updatedAt! }, { onSuccess: on.saved, onError: failed })
  }
  const shown = update.error && !staleCurrent(update.error)
  const codeError = CODE_ERRORS.has(errorCode(create.error) ?? "") ? create.error : null
  const error = (codeError ? null : create.error) ?? (shown ? update.error : null)
  return { save, error, codeError, pending: create.isPending || update.isPending }
}

/** The browser draft of the form: keyed by the record's notation, or `new:<class IRI>` for a new record of that class form. */
function useEditorDraft(
  slug: string,
  record: RecordOut | null,
  form: PinnedClassForm | undefined,
  base: Base,
  data: JsonObject,
  dirty: boolean,
  editable: boolean
) {
  const draftBase = useMemo(
    () => (record && base.updatedAt ? { data: base.data, updatedAt: base.updatedAt } : null),
    [record, base]
  )
  return useRecordDraft(slug, record?.id ?? `new:${form?.uri ?? ""}`, record?.data, data, draftBase, dirty, editable)
}

/**
 * The form state of one record of the class form `form`: explicit save, optimistic lock with a three-way merge on 409 (WP-024 D7).
 * A restored browser draft is merged the same way when the record was saved since the draft's base (ADR-0024 A3); drafts of new
 * records are kept per class form (`new:<class IRI>`, never a notation). `initial`: the data a new record starts with (a linked list's
 * preset back reference, WP-156). A new record is created with the typed code (`codeInput`, empty = generated) and opens at its
 * notation once saved (WP-163, ADR-0031); a deprecated record is read-only.
 */
export function useRecordEditor(
  project: ProjectDetailOut,
  schemas: RecordSchemas,
  record: RecordOut | null,
  form: PinnedClassForm | undefined,
  initial: JsonObject = {}
) {
  const navigate = useNavigate()
  const editable = canEdit(project) && record?.status !== "deprecated"
  const state = useRecordState(record, initial)
  const [code, setCode] = useState("")
  const { base, setRaw, setNotice, rebase } = state
  const findings = useRecordFindings(schemas.structure, schemas.conformance, state.raw)
  const dirty = JSON.stringify(findings.data) !== JSON.stringify(base.data)
  const guard = useUnsavedChangesGuard(editable && dirty)
  const draft = useEditorDraft(project.slug, record, form, base, findings.data, dirty, editable)
  const { conflict, merge, resolve } = useMerge(schemas.structure, (merged, theirs) => rebase(theirs, merged, "merged"))
  const saving = useRecordSave(project.slug, form?.uri, record, base.updatedAt, {
    saved: (result) => {
      draft.clear()
      rebase({ data: result.data, updatedAt: result.updated_at, issues: result.issues }, result.data, "saved")
      if (record) return
      guard.allow()
      navigate(`/p/${project.slug}/records/${result.id}`, { replace: true, state: { saved: true } })
    },
    stale: (current) => merge(base.data, findings.data, { ...current, issues: base.issues }),
  })
  const save = () => {
    setNotice(null)
    saving.save(findings.data, code)
  }
  const restore = () => {
    const offer = draft.take()
    if (offer.base && offer.base.updatedAt !== base.updatedAt) merge(offer.base.data, offer.data, base)
    else setRaw(offer.data)
  }
  const codeInput = { value: code, onChange: setCode, error: saving.codeError }
  return { ...state, ...saving, editable, findings, dirty, guard, draft, restore, save, conflict, resolve, codeInput }
}
