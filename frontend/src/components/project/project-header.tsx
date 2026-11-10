import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { DeleteProjectButton } from "@/components/project/delete-project-button"
import { ProjectBadges } from "@/components/projects/project-badges"
import { CopyButton } from "@/components/values/copy-button"
import { LangText } from "@/components/values/lang-text"
import { canManage } from "@/lib/roles"

/** Title, labels and URI of a project; owner actions by role (the API checks again). */
export function ProjectHeader({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  return (
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold"><LangText value={project.title} /></h1>
        <ProjectBadges project={project} />
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <span>{t("project.uri")}</span>
          <span className="font-mono break-all">{project.effective_uri}</span>
          <CopyButton value={project.effective_uri} />
        </p>
      </div>
      {canManage(project) && <DeleteProjectButton project={project} />}
    </header>
  )
}
