import { ProjectMembers } from "@/components/members/project-members"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectMembersPage() {
  return <ProjectMembers project={useProjectContext()} />
}
