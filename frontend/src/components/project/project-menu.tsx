import { useState } from "react"
import { useTranslation } from "react-i18next"
import { EllipsisIcon } from "lucide-react"
import type { ProjectOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DeleteProjectDialog } from "@/components/project/delete-project-dialog"
import { canManage } from "@/lib/roles"

/** The project's secondary actions (⋯): copy its web address; delete for owners (the API checks again). */
export function ProjectMenu({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const [deleting, setDeleting] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(project.effective_uri).catch(() => undefined)
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("project.menu")}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={copy}>{t("project.copyAddress")}</DropdownMenuItem>
          {canManage(project) && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                {t("project.deleteMenu")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteProjectDialog project={project} open={deleting} onOpenChange={setDeleting} />
    </>
  )
}
