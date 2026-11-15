import { ReleaseList } from "@/components/project/release-list"
import { useProjectContext } from "@/hooks/use-project-context"
import { canEdit, canManage } from "@/lib/roles"

export function ProjectReleasesPage() {
  const project = useProjectContext()
  const frozen = project.origin === "frozen"
  return (
    <ReleaseList
      slug={project.slug}
      kind={project.kind}
      canPublish={canEdit(project) && !frozen}
      canUploadEdition={canManage(project) && frozen}
    />
  )
}
