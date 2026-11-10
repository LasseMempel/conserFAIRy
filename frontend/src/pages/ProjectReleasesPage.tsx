import { ReleaseList } from "@/components/project/release-list"
import { useProjectContext } from "@/hooks/use-project-context"
import { canEdit } from "@/lib/roles"

export function ProjectReleasesPage() {
  const project = useProjectContext()
  return <ReleaseList slug={project.slug} kind={project.kind} canPublish={canEdit(project) && project.origin !== "frozen"} />
}
