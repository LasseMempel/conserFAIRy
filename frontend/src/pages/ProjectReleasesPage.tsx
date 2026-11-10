import { ReleaseList } from "@/components/project/release-list"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectReleasesPage() {
  const project = useProjectContext()
  return <ReleaseList slug={project.slug} kind={project.kind} />
}
