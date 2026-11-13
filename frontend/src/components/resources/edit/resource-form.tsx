import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut, ResourceOut } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import type { FieldContext } from "@/components/resources/edit/field-input"
import { RegistryForm, type FormTexts } from "@/components/resources/edit/registry-form"
import { HIERARCHY, OBJECT_PROPERTY, staleResource, useCreateResource, useRegistry, useUpdateResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import { formFields, newValues, placeHierarchyError, type FormValues } from "@/lib/resource-form"

type Target = { resource: ResourceOut } | { type: string; parent: string | null; values?: FormValues }
type Props = {
  slug: string; target: Target; types?: string[]; context: FieldContext; onDone: (localId: string | null) => void
  onDirtyChange?: (dirty: boolean) => void
}

/**
 * Create or edit a concept, class or property; the inputs come from the property registry (ADR-0012/0016), the form and its
 * conflict handling from `RegistryForm`. `types`: kinds a new entry may have (object or datatype property), asked first.
 */
export function ResourceForm({ slug, target, types, context, onDone, onDirtyChange }: Props) {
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
  return <Form key={chosen} slug={slug} target={keyed} properties={registry.data} context={context} onDone={onDone} header={typeChoice}
    onDirtyChange={onDirtyChange} />
}

function Form({ slug, target, properties, context, onDone, header, onDirtyChange }: Omit<Props, "types"> & {
  properties: PropertyOut[]; header: React.ReactNode
}) {
  const { t } = useTranslation()
  const type = "resource" in target ? target.resource.type : target.type
  const create = useCreateResource(slug)
  const update = useUpdateResource(slug)
  const save = "resource" in target ? update : create
  const stale = staleResource(save.error)
  const texts: FormTexts = {
    title: t("resources.form.title"), refreshed: t("resources.form.refreshed"), unsavedDescription: t("resources.form.unsavedDescription"),
    conflictTitle: t("resources.form.conflictTitle"), conflictDescription: t("resources.form.conflictDescription"),
  }
  const onSave = async (data: Record<string, unknown>, base: string | number | null) => {
    if (!("resource" in target)) return (await create.mutateAsync({ type, data })).local_id
    return (await update.mutateAsync({ localId: target.resource.local_id ?? "", data, updatedAt: String(base ?? "") })).local_id
  }
  return (
    <RegistryForm properties={properties} context={context} texts={texts} header={header} onDirtyChange={onDirtyChange}
      stored={"resource" in target ? { data: target.resource.data, version: target.resource.updated_at } : null}
      initial={"resource" in target ? undefined : { ...newValues(formFields(properties), HIERARCHY[type], target.parent), ...target.values }}
      saving={save.isPending} error={save.error} adapt={(problem, error) => placeHierarchyError(problem, error, HIERARCHY[type])}
      conflict={stale && { data: stale.data, version: stale.updated_at }} onSave={onSave} onReset={() => save.reset()}
      onDone={(saved) => onDone(saved ?? ("resource" in target ? target.resource.local_id : null))} />
  )
}
