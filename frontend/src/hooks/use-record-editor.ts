import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import type { PinnedClassForm, ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import type { Json, JsonObject, Schema } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import { useRecordDraft } from "@/hooks/use-record-draft"
import { addressReleased, useRecordAddress } from "@/hooks/use-record-address"
import { staleCurrent, useRecordMutations, type RecordSchemas } from "@/hooks/use-records"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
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

/** Create, or update under the optimistic lock: a 409 hands the newer saved version to `stale` and a refused address change to
 * `refused` (true when it was one) instead of showing an error. */
function useRecordSave(
  slug: string,
  cls: string | undefined,
  record: RecordOut | null,
  updatedAt: string | null,
  on: { saved: (result: RecordOut) => void; stale: (current: Base) => void; refused: (error: unknown) => boolean }
) {
  const { create, update } = useRecordMutations(slug)
  const failed = (error: unknown) => {
    const current = staleCurrent(error)
    if (current) on.stale({ data: current.data, updatedAt: current.updated_at, issues: [] })
    else on.refused(error)
  }
  const save = (data: JsonObject) => {
    if (!record) create.mutate({ data, cls }, { onSuccess: on.saved })
    else update.mutate({ id: record.id, data, updatedAt: updatedAt! }, { onSuccess: on.saved, onError: failed })
  }
  const shown = update.error && !staleCurrent(update.error) && !addressReleased(update.error)
  const error = create.error ?? (shown ? update.error : null)
  return { save, error, pending: create.isPending || update.isPending }
}

/** The browser draft of the form: keyed by the record's address, or `new:<word>` for a new record of that class form. */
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
  return useRecordDraft(slug, record?.id ?? `new:${form?.word ?? ""}`, record?.data, data, draftBase, dirty, editable)
}

/**
 * The form state of one record of the class form `form`: explicit save, optimistic lock with a three-way merge on 409 (WP-024 D7).
 * A restored browser draft is merged the same way when the record was saved since the draft's base (ADR-0024 A3); drafts of new
 * records are kept per class form (`new:<word>`, never an address). `initial`: the data a new record starts with (a linked list's
 * preset back reference, WP-156). A saved record follows its address (`address`, WP-163); a replaced record is read-only.
 */
export function useRecordEditor(
  project: ProjectDetailOut,
  schemas: RecordSchemas,
  record: RecordOut | null,
  form: PinnedClassForm | undefined,
  initial: JsonObject = {}
) {
  const editable = canEdit(project) && record?.status !== "deprecated"
  const state = useRecordState(record, initial)
  const { base, setRaw, setNotice, rebase } = state
  const findings = useRecordFindings(schemas.structure, schemas.conformance, state.raw)
  const dirty = JSON.stringify(findings.data) !== JSON.stringify(base.data)
  const guard = useUnsavedChangesGuard(editable && dirty)
  const draft = useEditorDraft(project.slug, record, form, base, findings.data, dirty, editable)
  const { conflict, merge, resolve } = useMerge(schemas.structure, (merged, theirs) => rebase(theirs, merged, "merged"))
  const shown = { saved: base.data, updatedAt: base.updatedAt, data: findings.data, set: setRaw }
  const address = useRecordAddress(project.slug, record, shown, () => {
    draft.clear()
    guard.allow()
  })
  const saving = useRecordSave(project.slug, form?.uri, record, base.updatedAt, {
    saved: (result) => {
      draft.clear()
      rebase({ data: result.data, updatedAt: result.updated_at, issues: result.issues }, result.data, "saved")
      address.follow(result)
    },
    stale: (current) => merge(base.data, findings.data, { ...current, issues: base.issues }),
    refused: address.refuse,
  })
  const save = () => {
    setNotice(null)
    saving.save(findings.data)
  }
  const restore = () => {
    const offer = draft.take()
    if (offer.base && offer.base.updatedAt !== base.updatedAt) merge(offer.base.data, offer.data, base)
    else setRaw(offer.data)
  }
  return { ...state, ...saving, editable, findings, dirty, guard, draft, restore, save, conflict, resolve, address }
}
