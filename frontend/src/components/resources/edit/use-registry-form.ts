import { useEffect, useRef, useState } from "react"
import type { PropertyOut } from "@/api/app/types.gen"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { toProblem, withoutFields, type ApiProblem } from "@/lib/api-errors"
import { formFields, fromData, toData, type FormField, type FormValues } from "@/lib/resource-form"

/** Stored data and the version it was read at (an entry's `updated_at`, a project's `revision`). */
export type Stored = { data: Record<string, unknown>; version: string | number }
/** The edited values and the version they are based on, always set together (ADR-0024 A1); `base` null for a new entry. */
type Copy = { values: FormValues; rest: Record<string, unknown>; base: Stored["version"] | null }

/** The props of `RegistryForm` that its state needs. */
export type RegistryFormState<T> = {
  properties: PropertyOut[]
  /** The stored data, or null for a new entry, which starts from `initial`. */
  stored: Stored | null
  initial?: FormValues
  /** Changes made outside the fields (the header's own inputs, e.g. the value type of a property) count as unsaved changes. */
  changed?: boolean
  /** The save's error unless it is a conflict; `adapt` moves its lines to fields before they are shown. */
  error: unknown
  adapt?: (problem: ApiProblem, error: unknown) => ApiProblem
  /** The newer stored version a stale save met (409); the conflict dialog is open while it is set. */
  conflict: Stored | null
  onSave: (data: Record<string, unknown>, base: Stored["version"] | null) => Promise<T>
  /** Clears the save's error (keep editing, or after reloading the newer version). */
  onReset: () => void
  /** Told when the conflict dialog reloaded the newer version, so the header's own inputs can follow (a clean form's refresh is
   * seen by the caller through `stored`). */
  onReload?: (stored: Stored) => void
  /** After a save with its result, or `null` on cancel. */
  onDone: (saved: T | null) => void
  /** Told when the form gets or loses unsaved changes (false again when it closes). */
  onDirtyChange?: (dirty: boolean) => void
}

function copyOf(properties: PropertyOut[], stored: Stored | null, initial?: FormValues): Copy {
  if (stored) return { ...fromData(formFields(properties), stored.data), base: stored.version }
  return { values: initial ?? fromData(formFields(properties), {}).values, rest: {}, base: null }
}

/** The save's error unless it is a conflict, without the lines its fields show. */
function problemOf(
  { error, conflict, adapt }: Pick<RegistryFormState<unknown>, "error" | "conflict" | "adapt">,
  fields: FormField[]
): ApiProblem | null {
  if (!error || conflict) return null
  const problem = adapt ? adapt(toProblem(error), error) : toProblem(error)
  return withoutFields(
    problem,
    fields.map((f) => f.name)
  )
}

/** Tells `onDirtyChange` when the form gets or loses unsaved changes, and false again when it closes. */
function useReportDirty(dirty: boolean, onDirtyChange?: (dirty: boolean) => void) {
  const report = useRef(onDirtyChange)
  useEffect(() => {
    report.current = onDirtyChange
  })
  useEffect(() => {
    report.current?.(dirty)
    return () => report.current?.(false)
  }, [dirty])
}

/**
 * The edited copy of a registry form: a newer stored version replaces a clean copy (`refreshed`) and leaves a changed one on its
 * old base, so its save meets the conflict dialog (ADR-0024 A2); `reload` takes the conflict's newer version.
 */
export function useRegistryForm<T>(state: RegistryFormState<T>) {
  const { properties, stored, changed = false, conflict, onReset, onDone } = state
  const fields = formFields(properties)
  const [copy, setCopy] = useState(() => copyOf(properties, stored, state.initial))
  const [edited, setEdited] = useState(false)
  const dirty = edited || changed
  const [refreshed, setRefreshed] = useState(false)
  const seenVersion = stored?.version ?? null
  const [seen, setSeen] = useState(seenVersion)
  if (seenVersion !== seen) {
    setSeen(seenVersion)
    if (!dirty && stored) {
      setCopy(copyOf(properties, stored))
      setRefreshed(true)
    }
  }
  const guard = useUnsavedChangesGuard(dirty, { search: true })
  useReportDirty(dirty, state.onDirtyChange)
  const finish = (saved: T | null) => {
    guard.allow()
    onDone(saved)
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    state.onSave(toData(fields, copy.values, copy.rest), copy.base).then(finish, () => {})
  }
  const change = (name: string, value: unknown) => {
    setCopy((current) => ({ ...current, values: { ...current.values, [name]: value } }))
    setEdited(true)
    setRefreshed(false)
  }
  const reload = (newer: Stored) => {
    setCopy(copyOf(properties, newer))
    setEdited(false)
    state.onReload?.(newer)
    onReset()
  }
  const problem = problemOf(state, fields)
  return { fields, values: copy.values, dirty, refreshed, guard, finish, submit, change, reload, problem, conflict }
}
