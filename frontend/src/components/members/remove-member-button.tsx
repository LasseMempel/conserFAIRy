import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { MemberOut, ProjectOut } from "@/api/app/types.gen"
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { useMemberMutations } from "@/hooks/use-members"
import { toProblem } from "@/lib/api-errors"

/** Remove a member after confirmation; removing yourself from a private project leads back to the project list. */
export function RemoveMemberButton({
  project,
  member,
  self,
}: {
  project: ProjectOut
  member: MemberOut & { orcid: string }
  self: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { remove } = useMemberMutations(project.slug)
  return (
    <AlertDialog onOpenChange={() => remove.reset()}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm">
          {t("members.remove")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {self ? t("members.removeSelfTitle") : t("members.removeTitle", { name: member.display_name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {self ? t("members.removeSelfDescription") : t("members.removeDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error && <ProblemAlert problem={toProblem(remove.error)} />}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={remove.isPending}
            onClick={(event) => {
              event.preventDefault()
              remove.mutate(member.orcid, {
                onSuccess: () => {
                  if (self && project.visibility === "private") navigate("/")
                },
              })
            }}
          >
            {t("members.removeConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
