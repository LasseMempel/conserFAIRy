import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useDeleteProject } from "@/hooks/use-projects"
import { toProblem } from "@/lib/api-errors"

/** Delete a project after confirmation (opened from the project menu); the API refuses published projects (409) and the message is shown. */
export function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: ProjectOut
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const mutation = useDeleteProject()
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        mutation.reset()
        onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("project.deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("project.deleteDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.error && <ProblemAlert problem={toProblem(mutation.error)} />}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={mutation.isPending}
            onClick={(event) => {
              event.preventDefault()
              mutation.mutate(project.slug, { onSuccess: () => navigate("/") })
            }}
          >
            {t("project.deleteConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
