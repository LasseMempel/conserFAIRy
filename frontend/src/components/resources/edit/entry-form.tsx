import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut, ResourceOut } from "@/api/app/types.gen"
import { useEditor } from "@/components/resources/edit/use-editor"
import { RegistryForm, type FormTexts } from "@/components/resources/edit/registry-form"
import type { Stored } from "@/components/resources/edit/use-registry-form"
import { HIERARCHY, staleResource, useCreateResource, useUpdateResource } from "@/hooks/use-resources"
import { formFields, newValues, placeHierarchyError, type FormValues } from "@/lib/resource-form"

export type Target = { resource: ResourceOut } | { type: string; parent: string | null; values?: FormValues }
/** What a save sends: the entry's type (a property may switch between value and relation, WP-146) and its data. */
export type Attempt = { type: string; data: Record<string, unknown> }

/**
 * How a kind of entry adds its own inputs above the registry fields (WP-124: the value type of a property, the term mark of a class):
 * `shown` trims the stored data for the fields, `prepare` turns the fields' data into what is saved, `notice` follows a refused save.
 */
export type Shape = {
  header?: ReactNode
  changed?: boolean
  shown?: (data: Record<string, unknown>) => Record<string, unknown>
  prepare?: (data: Record<string, unknown>) => Attempt
  notice?: (error: unknown, attempt: Attempt | null) => ReactNode
  onReload?: (stored: Stored) => void
}

type Props = {
  target: Target
  properties: PropertyOut[]
  shape?: Shape
  onDone: (localId: string | null) => void
  onDirtyChange?: (dirty: boolean) => void
}

/** Create or save one concept, class or property with its conflict handling (`RegistryForm`, ADR-0024). */
export function EntryForm({ target, properties, shape = {}, onDone, onDirtyChange }: Props) {
  const { t } = useTranslation()
  const { slug } = useEditor()
  const type = "resource" in target ? target.resource.type : target.type
  const create = useCreateResource(slug)
  const update = useUpdateResource(slug)
  const save = "resource" in target ? update : create
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const stale = staleResource(save.error)
  const shown = shape.shown ?? ((data: Record<string, unknown>) => data)
  const texts: FormTexts = {
    title: t("resources.form.title"),
    refreshed: t("resources.form.refreshed"),
    unsavedDescription: t("resources.form.unsavedDescription"),
    conflictTitle: t("resources.form.conflictTitle"),
    conflictDescription: t("resources.form.conflictDescription"),
  }
  const onSave = async (fields: Record<string, unknown>, base: string | number | null) => {
    const next = shape.prepare ? shape.prepare(fields) : { type, data: fields }
    setAttempt(next)
    if (!("resource" in target)) return (await create.mutateAsync(next)).local_id
    const changedType = next.type !== target.resource.type ? next.type : undefined
    return (
      await update.mutateAsync({
        localId: target.resource.local_id ?? "",
        data: next.data,
        updatedAt: String(base ?? ""),
        type: changedType,
      })
    ).local_id
  }
  return (
    <RegistryForm
      properties={properties}
      texts={texts}
      header={shape.header}
      changed={shape.changed}
      notice={save.error && !stale ? shape.notice?.(save.error, attempt) : null}
      onDirtyChange={onDirtyChange}
      stored={"resource" in target ? { data: shown(target.resource.data), version: target.resource.updated_at } : null}
      initial={
        "resource" in target
          ? undefined
          : { ...newValues(formFields(properties), HIERARCHY[type], target.parent), ...target.values }
      }
      saving={save.isPending}
      error={save.error}
      adapt={(problem, error) => placeHierarchyError(problem, error, HIERARCHY[type])}
      conflict={stale && { data: shown(stale.data), version: stale.updated_at }}
      onSave={onSave}
      onReset={() => save.reset()}
      onReload={() => {
        if (stale) shape.onReload?.({ data: stale.data, version: stale.updated_at })
      }}
      onDone={(saved) => onDone(saved ?? ("resource" in target ? target.resource.local_id : null))}
    />
  )
}
