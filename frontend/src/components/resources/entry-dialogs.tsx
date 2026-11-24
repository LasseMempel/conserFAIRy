import { useTranslation } from "react-i18next"
import type { Ref, ResourceOut } from "@/api/app/types.gen"
import { DeleteResourceDialog } from "@/components/resources/delete-resource-dialog"
import { DeprecateResourceDialog } from "@/components/resources/deprecate-resource-dialog"
import { RefInput } from "@/components/resources/edit/ref-input"
import { MoveResourceDialog } from "@/components/resources/move-resource-dialog"
import type { RefHandler } from "@/components/resources/property-value"
import type { EntryDialog } from "@/hooks/use-entry-actions"
import { useResource, useResourceDeprecation } from "@/hooks/use-resources"
import type { Ref as FormRef } from "@/lib/resource-form"
import type { Tree } from "@/lib/tree"

type Props = {
  slug: string
  /** The dialog an entry action opened (`useEntryActions`), null while none is open. */
  dialog: EntryDialog | null
  tree?: Tree
  refs: RefHandler
  onClose: () => void
  onDeleted: (localId: string) => void
  onMoved: (notice: string) => void
}

function Deprecate({
  slug,
  resource,
  tree,
  refs,
  onClose,
}: Omit<Props, "dialog" | "onDeleted" | "onMoved"> & {
  resource: ResourceOut
}) {
  const { t } = useTranslation()
  const deprecate = useResourceDeprecation(slug, resource.local_id ?? "")
  return (
    <DeprecateResourceDialog
      initial={{ replacedBy: (resource.replaced_by as Ref | null) ?? null, updatedAt: resource.updated_at }}
      deprecate={deprecate}
      onClose={onClose}
    >
      {(value, onChange) => (
        <RefInput
          label={t("resources.deprecate.replacement")}
          value={value as FormRef | null}
          multi={false}
          onChange={(next) => onChange(next as Ref | null)}
          tree={tree}
          refs={refs}
          self={resource.local_id ?? ""}
        />
      )}
    </DeprecateResourceDialog>
  )
}

/** The dialogs behind an entry's actions: move to another parent (terms, classes), mark as no longer in use, delete, or remove a taken
 * copy; move and deprecate read the entry first (from the cache when its details are open). The API checks role and release again. */
export function EntryDialogs({ slug, dialog, tree, refs, onClose, onDeleted, onMoved }: Props) {
  const loaded = useResource(slug, dialog && dialog.kind !== "delete" ? dialog.localId : null).data
  const resource = loaded && dialog && loaded.local_id === dialog.localId ? loaded : null
  if (!dialog) return null
  if (dialog.kind === "delete")
    return (
      <DeleteResourceDialog
        slug={slug}
        localId={dialog.localId}
        refs={refs}
        reusedFrom={dialog.reusedFrom}
        onClose={onClose}
        onDeleted={() => {
          onClose()
          onDeleted(dialog.localId)
        }}
      />
    )
  if (!resource) return null
  if (dialog.kind === "move" && tree)
    return <MoveResourceDialog slug={slug} resource={resource} tree={tree} onClose={onClose} onMoved={onMoved} />
  if (dialog.kind === "deprecate")
    return <Deprecate slug={slug} resource={resource} tree={tree} refs={refs} onClose={onClose} />
  return null
}
