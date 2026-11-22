import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { MemberControls, MemberRow, RoleName } from "@/components/members/member-types"
import { RemoveMemberButton } from "@/components/members/remove-member-button"
import { RoleSelect } from "@/components/members/role-select"
import { ProblemAlert } from "@/components/problem-alert"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ExternalLink } from "@/components/values/external-link"
import { toProblem } from "@/lib/api-errors"
import { orcidUrl } from "@/lib/orcid"

type Props<R extends RoleName> = MemberControls<R> & { members: MemberRow<R>[] }

/** The members of a project or an organisation; with `manage`, roles are changed and members removed (the API keeps the last
 * owner or admin). */
export function MemberTable<R extends RoleName>({
  members,
  scope,
  mutations,
  manage,
  ownOrcid,
  onRemovedSelf,
}: Props<R>) {
  const { t } = useTranslation()
  const { change, remove } = mutations
  const [changing, setChanging] = useState<string | null>(null)
  return (
    <div className="grid gap-3">
      {change.error ? <ProblemAlert problem={toProblem(change.error)} /> : null}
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
                      roles={scope.roles}
                      value={member.role}
                      label={t("members.roleOf", { name: member.display_name })}
                      disabled={change.isPending && changing === orcid}
                      onChange={(role) => {
                        setChanging(orcid)
                        change.mutate({ orcid, role })
                      }}
                    />
                  ) : (
                    t(`roles.${member.role as RoleName}`)
                  )}
                </TableCell>
                {manage && (
                  <TableCell className="text-right">
                    {orcid !== null && (
                      <RemoveMemberButton
                        remove={remove}
                        scope={scope}
                        member={{ ...member, orcid }}
                        self={orcid === ownOrcid}
                        onRemovedSelf={onRemovedSelf}
                      />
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
