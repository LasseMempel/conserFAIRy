import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { AddMemberDialog } from "@/components/members/add-member-dialog"
import { MemberTable } from "@/components/members/member-table"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { useMembers } from "@/hooks/use-members"
import { useSession } from "@/hooks/use-session"
import { toProblem } from "@/lib/api-errors"
import { canManage } from "@/lib/roles"

/** The members tab: list for every reader, add/change/remove for owners (WP-045). */
export function ProjectMembers({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const members = useMembers(project.slug)
  const { user } = useSession()
  if (members.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (members.error) return <ProblemAlert problem={toProblem(members.error)} />
  return (
    <section className="grid gap-4">
      {canManage(project) && (
        <div className="flex justify-end">
          <AddMemberDialog slug={project.slug} />
        </div>
      )}
      <MemberTable project={project} members={members.data ?? []} ownOrcid={user?.orcid ?? null} />
    </section>
  )
}
