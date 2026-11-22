import { useNavigate } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { MemberSection } from "@/components/members/member-section"
import { PROJECT_SCOPE, useMemberMutations, useMembers } from "@/hooks/use-members"
import { useSession } from "@/hooks/use-session"
import { canManage } from "@/lib/roles"

/** The members tab: list for every reader, add/change/remove for owners (WP-045); leaving a private project leads back to the
 * project list. */
export function ProjectMembers({ project }: { project: ProjectOut }) {
  const navigate = useNavigate()
  const { user } = useSession()
  return (
    <MemberSection
      query={useMembers(project.slug)}
      mutations={useMemberMutations(project.slug)}
      scope={PROJECT_SCOPE}
      manage={canManage(project)}
      ownOrcid={user?.orcid ?? null}
      onRemovedSelf={() => project.visibility === "private" && navigate("/")}
    />
  )
}
