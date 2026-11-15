import { useEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut } from "@/api/app/types.gen"
import { ConflictDialog } from "@/components/conflict-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-guard"
import { FieldInput, type FieldContext } from "@/components/resources/edit/field-input"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { needsAlert, toProblem, withoutFields, type ApiProblem } from "@/lib/api-errors"
import { formFields, fromData, toData, type FormValues } from "@/lib/resource-form"

/** Stored data and the version it was read at (an entry's `updated_at`, a project's `revision`). */
export type Stored = { data: Record<string, unknown>; version: string | number }
/** The edited values and the version they are based on, always set together (ADR-0024 A1); `base` null for a new entry. */
type Copy = { values: FormValues; rest: Record<string, unknown>; base: Stored["version"] | null }
/** Texts that name what is edited (an entry, the description of a vocabulary …). */
export type FormTexts = {
  title: string
  refreshed: string
  unsavedDescription: string
  conflictTitle: string
  conflictDescription: string
}

type Props<T> = {
  properties: PropertyOut[]
  /** The stored data, or null for a new entry, which starts from `initial`. */
  stored: Stored | null
  initial?: FormValues
  context: FieldContext
  texts: FormTexts
  header?: ReactNode
  /** Changes made outside the fields (the header's own inputs, e.g. the value type of a property) count as unsaved changes. */
  changed?: boolean
  /** Shown below the save's error (e.g. the way out of a refused change). */
  notice?: ReactNode
  saving: boolean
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

/**
 * A form generated from the property registry (ADR-0012/0016). A newer stored version arriving while the form is open replaces a
 * clean form with a notice and leaves a changed one on its old base, so its save meets the conflict dialog (ADR-0024 A2).
 */
export function RegistryForm<T>({
  properties,
  stored,
  initial,
  context,
  texts,
  header,
  changed = false,
  notice,
  saving,
  error,
  adapt,
  conflict,
  onSave,
  onReset,
  onReload,
  onDone,
  onDirtyChange,
}: Props<T>) {
  const { t } = useTranslation()
  const label = usePropertyLabel()
  const fields = formFields(properties)
  const [copy, setCopy] = useState(() => copyOf(properties, stored, initial))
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
  const report = useRef(onDirtyChange)
  useEffect(() => {
    report.current = onDirtyChange
  })
  useEffect(() => {
    report.current?.(dirty)
    return () => report.current?.(false)
  }, [dirty])
  const finish = (saved: T | null) => {
    guard.allow()
    onDone(saved)
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    onSave(toData(fields, copy.values, copy.rest), copy.base).then(finish, () => {})
  }
  const change = (name: string, value: unknown) => {
    setCopy((current) => ({ ...current, values: { ...current.values, [name]: value } }))
    setEdited(true)
    setRefreshed(false)
  }
  const problem =
    error && !conflict
      ? withoutFields(
          adapt ? adapt(toProblem(error), error) : toProblem(error),
          fields.map((f) => f.name)
        )
      : null
  return (
    <form onSubmit={submit} className="grid gap-4" aria-label={texts.title}>
      {header}
      {refreshed && (
        <p role="status" className="text-sm text-muted-foreground">
          {texts.refreshed}
        </p>
      )}
      {fields.map((field) => (
        <FieldInput
          key={field.name}
          field={field}
          label={label(field.name)}
          value={copy.values[field.name]}
          context={context}
          error={problem?.fields[field.name]}
          onChange={(value) => change(field.name, value)}
        />
      ))}
      {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
      {notice}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background py-2">
        <Button type="submit" disabled={saving || (stored !== null && !dirty)}>
          {t("resources.form.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => finish(null)}>
          {t("common.cancel")}
        </Button>
        {dirty && (
          <span role="status" className="text-sm text-muted-foreground">
            {t("resources.form.unsaved")}
          </span>
        )}
      </div>
      {conflict && (
        <ConflictDialog
          title={texts.conflictTitle}
          description={texts.conflictDescription}
          onKeepEditing={onReset}
          onReload={() => {
            setCopy(copyOf(properties, conflict))
            setEdited(false)
            onReload?.(conflict)
            onReset()
          }}
        />
      )}
      <UnsavedChangesDialog blocker={guard.blocker} description={texts.unsavedDescription} />
    </form>
  )
}
