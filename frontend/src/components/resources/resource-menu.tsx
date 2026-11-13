import { useState } from "react"
import { useTranslation } from "react-i18next"
import { EllipsisIcon } from "lucide-react"
import type { ResourceOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DeleteResourceDialog } from "@/components/resources/delete-resource-dialog"
import { DeprecateResourceDialog } from "@/components/resources/deprecate-resource-dialog"
import type { RefHandler } from "@/components/resources/property-value"
import type { Tree } from "@/lib/tree"

type Props = { slug: string; resource: ResourceOut; tree?: Tree; refs: RefHandler; onDeleted: () => void }

/** The entry's secondary actions (⋯) for editors: mark as no longer in use, delete (the API checks role and release again). */
export function ResourceMenu({ slug, resource, tree, refs, onDeleted }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<"deprecate" | "delete" | null>(null)
  const close = () => setOpen(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" aria-label={t("resources.menu")}><EllipsisIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen("deprecate")}>{t("resources.deprecate.menu")}</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setOpen("delete")}>{t("resources.delete.menu")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {open === "deprecate" && <DeprecateResourceDialog slug={slug} resource={resource} tree={tree} refs={refs} onClose={close} />}
      {open === "delete" && (
        <DeleteResourceDialog slug={slug} localId={resource.local_id ?? ""} refs={refs} onClose={close}
          onDeleted={() => { close(); onDeleted() }} />
      )}
    </>
  )
}
