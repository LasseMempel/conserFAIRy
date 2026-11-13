import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut, ResourceOut } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { ConflictDialog } from "@/components/conflict-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-guard"
import { FieldInput, type FieldContext } from "@/components/resources/edit/field-input"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { HIERARCHY, OBJECT_PROPERTY, staleResource, useCreateResource, useRegistry, useUpdateResource } from "@/hooks/use-resources"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { formFields, fromData, newValues, placeHierarchyError, toData, type FormValues } from "@/lib/resource-form"

type Target = { resource: ResourceOut } | { type: string; parent: string | null }
type Props = { slug: string; target: Target; types?: string[]; context: FieldContext; onDone: (localId: string | null) => void }
/** The edited values and the version they are based on, always set together (ADR-0024 A1); `base` null for a new entry. */
type Copy = { values: FormValues; rest: Record<string, unknown>; base: string | null }

function copyOf(properties: PropertyOut[], target: Target): Copy {
  const fields = formFields(properties)
  if ("resource" in target) return { ...fromData(fields, target.resource.data), base: target.resource.updated_at }
  return { values: newValues(fields, HIERARCHY[target.type], target.parent), rest: {}, base: null }
}

/**
 * Create or edit a concept, class or property; the inputs come from the property registry (ADR-0012/0016). A newer version of the
 * entry arriving while the form is open replaces a clean form with a notice and leaves a changed one on its old base, so its save
 * meets the conflict dialog (ADR-0024 A2). `types`: kinds a new entry may have (object or datatype property), asked first.
 */
export function ResourceForm({ slug, target, types, context, onDone }: Props) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState("resource" in target ? target.resource.type : target.type)
  const registry = useRegistry(chosen)
  const typeChoice = !("resource" in target) && types && types.length > 1 && (
    <ChoiceGroup legend={t("resources.kind")} value={chosen} onChange={setChosen}
      choices={types.map((type) => ({ value: type, label: type === OBJECT_PROPERTY ? t("resources.objectProperty") : t("resources.datatypeProperty") }))} />
  )
  if (registry.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (!registry.data) return <ProblemAlert problem={toProblem(registry.error)} />
  const keyed = "resource" in target ? target : { ...target, type: chosen }
  return <Form key={chosen} slug={slug} target={keyed} properties={registry.data} context={context} onDone={onDone} header={typeChoice} />
}

function Form({ slug, target, properties, context, onDone, header }: {
  slug: string; target: Target; properties: PropertyOut[]; context: FieldContext; onDone: (localId: string | null) => void; header: React.ReactNode
}) {
  const { t } = useTranslation()
  const label = usePropertyLabel()
  const fields = formFields(properties)
  const type = "resource" in target ? target.resource.type : target.type
  const [copy, setCopy] = useState(() => copyOf(properties, target))
  const [dirty, setDirty] = useState(false)
  const [refreshed, setRefreshed] = useState(false)
  const seenVersion = "resource" in target ? target.resource.updated_at : null
  const [seen, setSeen] = useState(seenVersion)
  if (seenVersion !== seen) {
    setSeen(seenVersion)
    if (!dirty && "resource" in target) {
      setCopy(copyOf(properties, target))
      setRefreshed(true)
    }
  }
  const create = useCreateResource(slug)
  const update = useUpdateResource(slug)
  const save = "resource" in target ? update : create
  const guard = useUnsavedChangesGuard(dirty, { search: true })
  const finish = (localId: string | null) => {
    guard.allow()
    onDone(localId)
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const data = toData(fields, copy.values, copy.rest)
    if ("resource" in target) {
      update.mutate({ localId: target.resource.local_id ?? "", data, updatedAt: copy.base ?? "" }, { onSuccess: (saved) => finish(saved.local_id) })
    } else {
      create.mutate({ type, data }, { onSuccess: (created) => finish(created.local_id) })
    }
  }
  const change = (name: string, value: unknown) => {
    setCopy((current) => ({ ...current, values: { ...current.values, [name]: value } }))
    setDirty(true)
    setRefreshed(false)
  }
  const conflict = staleResource(save.error)
  const problem = save.error && !conflict
    ? withoutFields(placeHierarchyError(toProblem(save.error), save.error, HIERARCHY[type]), fields.map((f) => f.name))
    : null
  return (
    <form onSubmit={submit} className="grid gap-4" aria-label={t("resources.form.title")}>
      {header}
      {refreshed && <p role="status" className="text-sm text-muted-foreground">{t("resources.form.refreshed")}</p>}
      {fields.map((field) => (
        <FieldInput key={field.name} field={field} label={label(field.name)} value={copy.values[field.name]} context={context}
          error={problem?.fields[field.name]} onChange={(value) => change(field.name, value)} />
      ))}
      {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background py-2">
        <Button type="submit" disabled={save.isPending || ("resource" in target && !dirty)}>{t("resources.form.save")}</Button>
        <Button type="button" variant="ghost" onClick={() => finish("resource" in target ? target.resource.local_id : null)}>{t("common.cancel")}</Button>
        {dirty && <span role="status" className="text-sm text-muted-foreground">{t("resources.form.unsaved")}</span>}
      </div>
      {conflict && (
        <ConflictDialog title={t("resources.form.conflictTitle")} description={t("resources.form.conflictDescription")}
          onKeepEditing={() => save.reset()}
          onReload={() => { setCopy(copyOf(properties, { resource: conflict })); setDirty(false); save.reset() }} />
      )}
      <UnsavedChangesDialog blocker={guard.blocker} description={t("resources.form.unsavedDescription")} />
    </form>
  )
}
