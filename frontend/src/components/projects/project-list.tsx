import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { KindFilter } from "@/components/projects/kind-filter"
import { isKind } from "@/components/projects/project-labels"
import { ProjectTable } from "@/components/projects/project-table"
import { useProjects } from "@/hooks/use-projects"
import { toProblem } from "@/lib/api-errors"

/** The project list with the kind filter kept in the URL (`?kind=`). */
export function ProjectList() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const raw = params.get("kind") ?? ""
  const kind = isKind(raw) ? raw : undefined
  const projects = useProjects(kind)
  return (
    <div className="grid gap-4">
      <KindFilter value={kind} onChange={(next) => setParams(next ? { kind: next } : {})} />
      {projects.isLoading && <Spinner aria-label={t("common.loading")} />}
      {projects.error && <ProblemAlert problem={toProblem(projects.error)} />}
      {projects.data && <ProjectTable projects={projects.data} />}
    </div>
  )
}
