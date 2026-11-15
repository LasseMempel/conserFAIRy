import type { ProjectOut } from "@/api/app/types.gen"
import { PageHeader } from "@/components/page-header"
import { ProjectMenu } from "@/components/project/project-menu"
import { ProjectMeta } from "@/components/projects/project-meta"
import { LangText } from "@/components/values/lang-text"

/** Title and one plain meta line; the web address and delete live in the ⋯ menu (ADR-0023 A3). */
export function ProjectHeader({ project }: { project: ProjectOut }) {
  return (
    <PageHeader
      title={<LangText value={project.title} />}
      meta={<ProjectMeta project={project} />}
      actions={<ProjectMenu project={project} />}
    />
  )
}
