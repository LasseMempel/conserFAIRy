import { Navigate } from "react-router-dom"
import { ProjectOverview } from "@/components/project/project-overview"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectOverviewPage() {
  return <ProjectOverview project={useProjectContext()} />
}

/** `/p/:slug`: documentation projects start on their records, all others on the overview. */
export function ProjectIndexPage() {
  const project = useProjectContext()
  if (project.kind === "documentation") return <Navigate to="records" replace />
  return <ProjectOverview project={project} />
}
