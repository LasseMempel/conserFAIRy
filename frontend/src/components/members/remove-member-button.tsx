import { useTranslation } from "react-i18next"
import type { MemberMutations, MemberRow, MemberScope, RoleName } from "@/components/members/member-types"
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
import { toProblem } from "@/lib/api-errors"

/** Remove a member after confirmation; `onRemovedSelf` runs when the caller removed themselves. */
export function RemoveMemberButton<R extends RoleName>({
  remove,
  scope,
  member,
  self,
  onRemovedSelf,
}: {
  remove: MemberMutations<R>["remove"]
  scope: MemberScope<R>
  member: MemberRow<R> & { orcid: string }
  self: boolean
  onRemovedSelf?: () => void
}) {
  const { t } = useTranslation()
  const texts = `members.scopes.${scope.texts}` as const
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
            {self ? t(`${texts}.removeSelfTitle`) : t(`${texts}.removeTitle`, { name: member.display_name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {self ? t(`${texts}.removeSelfDescription`) : t("members.removeDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error ? <ProblemAlert problem={toProblem(remove.error)} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={remove.isPending}
            onClick={(event) => {
              event.preventDefault()
              remove.mutate(member.orcid, { onSuccess: () => self && onRemovedSelf?.() })
            }}
          >
            {t("members.removeConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
