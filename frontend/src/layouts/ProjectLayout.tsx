import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Outlet, useParams } from "react-router-dom"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { ProjectHeader } from "@/components/project/project-header"
import { ProjectNav } from "@/components/project/project-nav"
import { useProject } from "@/hooks/use-projects"
import { toProblem } from "@/lib/api-errors"
import { NotFoundPage } from "@/pages/NotFoundPage"

/** A project page: header, tab bar (with a slot for the tab's own switch and actions, `TabActions`), and the tab route; unknown or invisible projects show the not-found page. */
export function ProjectLayout() {
  const { t } = useTranslation()
  const { slug = "" } = useParams()
  const project = useProject(slug)
  const [tabActions, setTabActions] = useState<HTMLElement | null>(null)
  if (project.isLoading)
    return (
      <div className="p-4">
        <Spinner aria-label={t("common.loading")} />
      </div>
    )
  if (project.error)
    return (
      <div className="p-4">
        <ProblemAlert problem={toProblem(project.error)} />
      </div>
    )
  if (!project.data) return <NotFoundPage />
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <ProjectHeader project={project.data} />
      <ProjectNav project={project.data} actionsRef={setTabActions} />
      <Outlet context={{ project: project.data, tabActions }} />
    </div>
  )
}
