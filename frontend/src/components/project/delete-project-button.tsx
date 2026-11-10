import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { useDeleteProject } from "@/hooks/use-projects"
import { toProblem } from "@/lib/api-errors"

/** Delete a project after confirmation; the API refuses released projects (409) and the message is shown. */
export function DeleteProjectButton({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const mutation = useDeleteProject()
  return (
    <AlertDialog onOpenChange={() => mutation.reset()}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" size="sm">{t("project.delete")}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("project.deleteTitle", { slug: project.slug })}</AlertDialogTitle>
          <AlertDialogDescription>{t("project.deleteDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.error && <ProblemAlert problem={toProblem(mutation.error)} />}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={mutation.isPending} onClick={(event) => {
            event.preventDefault()
            mutation.mutate(project.slug, { onSuccess: () => navigate("/") })
          }}>
            {t("project.deleteConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
