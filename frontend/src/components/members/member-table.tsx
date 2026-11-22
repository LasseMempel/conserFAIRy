import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { MemberOut, ProjectOut } from "@/api/app/types.gen"
import { RemoveMemberButton } from "@/components/members/remove-member-button"
import { RoleSelect } from "@/components/members/role-select"
import { ProblemAlert } from "@/components/problem-alert"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ExternalLink } from "@/components/values/external-link"
import { useMemberMutations } from "@/hooks/use-members"
import { toProblem } from "@/lib/api-errors"
import { orcidUrl } from "@/lib/orcid"
import { canManage } from "@/lib/roles"

type Props = { project: ProjectOut; members: MemberOut[]; ownOrcid: string | null }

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
                      <RemoveMemberButton project={project} member={{ ...member, orcid }} self={orcid === ownOrcid} />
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
