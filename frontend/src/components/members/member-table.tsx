import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { MemberOut, ProjectOut } from "@/api/app/types.gen"
import { RoleSelect } from "@/components/members/role-select"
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ExternalLink } from "@/components/values/external-link"
import { useMemberMutations } from "@/hooks/use-members"
import { toProblem } from "@/lib/api-errors"
import { orcidUrl } from "@/lib/orcid"
import { canManage } from "@/lib/roles"

type Props = { project: ProjectOut; members: MemberOut[]; ownOrcid: string | null }

/** Remove a member after confirmation; removing yourself from a private project leads back to the project list. */
function RemoveButton({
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

/** The members of a project; owners change roles and remove members (the API keeps at least one owner). */
export function MemberTable({ project, members, ownOrcid }: Props) {
  const { t } = useTranslation()
  const manage = canManage(project)
  const { change } = useMemberMutations(project.slug)
  const [changing, setChanging] = useState<string | null>(null)
  return (
    <div className="grid gap-3">
      {change.error && <ProblemAlert problem={toProblem(change.error)} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("members.name")}</TableHead>
            <TableHead>{t("members.orcid")}</TableHead>
            <TableHead>{t("members.role")}</TableHead>
            {manage && (
              <TableHead>
                <span className="sr-only">{t("members.actions")}</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((member) => {
            const orcid = member.orcid
            const key = orcid ?? member.display_name
            const editable = manage && orcid !== null
            return (
              <TableRow key={key}>
                <TableCell>{member.display_name}</TableCell>
                <TableCell className="font-mono">
                  {orcid ? <ExternalLink href={orcidUrl(orcid)}>{orcid}</ExternalLink> : t("common.none")}
                </TableCell>
                <TableCell>
                  {editable ? (
                    <RoleSelect
                      value={member.role}
                      label={t("members.roleOf", { name: member.display_name })}
                      disabled={change.isPending && changing === orcid}
                      onChange={(role) => {
                        setChanging(orcid)
                        change.mutate({ orcid, role })
                      }}
                    />
                  ) : (
                    t(`roles.${member.role}`)
                  )}
                </TableCell>
                {manage && (
                  <TableCell className="text-right">
                    {orcid !== null && (
                      <RemoveButton project={project} member={{ ...member, orcid }} self={orcid === ownOrcid} />
                    )}
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
