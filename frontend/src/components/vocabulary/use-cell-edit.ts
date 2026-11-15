import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { PropertyOut, ResourceOut } from "@/api/app/types.gen"
import { HIERARCHY, invalidateResources, staleResource, useUpdateResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import { formFields, fromData, placeHierarchyError, toData, type FormField } from "@/lib/resource-form"

/**
 * One cell being edited: it keeps the whole entry as it was when editing started, with its `updated_at` (ADR-0024 A1), and `save`
 * sends the entry with only this field changed. A stale save refetches the table and leaves `conflict` set (A2).
 */
export function useCellEdit(
  slug: string,
  concept: ResourceOut,
  properties: PropertyOut[],
  field: FormField,
  onClose: () => void
) {
  const queryClient = useQueryClient()
  const update = useUpdateResource(slug)
  const [copy] = useState(() => ({ ...fromData(formFields(properties), concept.data), base: concept.updated_at }))
  const [value, setValue] = useState(copy.values[field.name])
  const conflict = staleResource(update.error)
  const problem =
    update.error && !conflict
      ? placeHierarchyError(toProblem(update.error), update.error, HIERARCHY[concept.type])
      : null
  const save = () =>
    update.mutate(
      {
        localId: concept.local_id ?? "",
        data: toData(formFields(properties), { ...copy.values, [field.name]: value }, copy.rest),
        updatedAt: copy.base,
      },
      {
        onSuccess: onClose,
        onError: (error) => {
          if (staleResource(error)) return invalidateResources(queryClient, slug)
        },
      }
    )
  return { value, setValue, save, pending: update.isPending, reset: () => update.reset(), conflict, problem }
}
