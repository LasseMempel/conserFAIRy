import { useState } from "react"
import { useTranslation } from "react-i18next"
import { EllipsisIcon } from "lucide-react"
import type { ResourceOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DeleteResourceDialog } from "@/components/resources/delete-resource-dialog"
import { DeprecateResourceDialog } from "@/components/resources/deprecate-resource-dialog"
import { MoveResourceDialog } from "@/components/resources/move-resource-dialog"
import type { RefHandler } from "@/components/resources/property-value"
import { MOVABLE } from "@/lib/move"
import type { Tree } from "@/lib/tree"

type Props = {
  slug: string
  resource: ResourceOut
  tree?: Tree
  refs: RefHandler
  onDeleted: () => void
  onMoved: (notice: string) => void
  /** A read-only copy taken from this built-on data model (slug): it can only be removed again (WP-119). */
  reusedFrom?: string
}

/** The entry's secondary actions (⋯) for editors: move to another parent (terms, classes), mark as no longer in use, delete (the API
 * checks role and release again); for a taken copy only "Remove from this data model". */
export function ResourceMenu({ slug, resource, tree, refs, onDeleted, onMoved, reusedFrom }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<"move" | "deprecate" | "delete" | null>(null)
  const close = () => setOpen(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" aria-label={t("resources.menu")}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!reusedFrom && tree && MOVABLE[resource.type] && (
            <DropdownMenuItem onSelect={() => setOpen("move")}>{t("resources.move.menu")}</DropdownMenuItem>
          )}
          {!reusedFrom && (
            <DropdownMenuItem onSelect={() => setOpen("deprecate")}>{t("resources.deprecate.menu")}</DropdownMenuItem>
          )}
          <DropdownMenuItem variant="destructive" onSelect={() => setOpen("delete")}>
            {reusedFrom ? t("buildsOn.remove.menu") : t("resources.delete.menu")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {open === "move" && tree && (
        <MoveResourceDialog slug={slug} resource={resource} tree={tree} onClose={close} onMoved={onMoved} />
      )}
      {open === "deprecate" && (
        <DeprecateResourceDialog slug={slug} resource={resource} tree={tree} refs={refs} onClose={close} />
      )}
      {open === "delete" && (
        <DeleteResourceDialog
          slug={slug}
          localId={resource.local_id ?? ""}
          refs={refs}
          reusedFrom={reusedFrom}
          onClose={close}
          onDeleted={() => {
            close()
            onDeleted()
          }}
        />
      )}
    </>
  )
}
