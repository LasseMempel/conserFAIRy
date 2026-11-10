import { ProjectOverview } from "@/components/project/project-overview"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectOverviewPage() {
  return <ProjectOverview project={useProjectContext()} />
}
