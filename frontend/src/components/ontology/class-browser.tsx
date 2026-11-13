import { lazy, Suspense } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { ResourceTree } from "@/components/resources/resource-tree"
import { ViewSwitch } from "@/components/resources/view-switch"
import { CLASS, useResourceTree } from "@/hooks/use-resources"
import { useSelectedItem } from "@/hooks/use-selected-item"
import { useTreeMove } from "@/hooks/use-tree-move"
import { useView } from "@/hooks/use-view"
import { toProblem } from "@/lib/api-errors"

// The graph library is loaded only when the graph is shown, so it stays out of the main bundle.
const ClassGraph = lazy(() => import("@/components/ontology/class-graph").then((m) => ({ default: m.ClassGraph })))

/** The class hierarchy (`rdfs:subClassOf` inside the project; classes whose parents are external are roots) as a list or a graph
 * (remembered per project), with the detail panel. */
export function ClassBrowser({ project }: { project: ProjectOut }) {
  const { t, i18n } = useTranslation()
  const [view, setView] = useView("classes", project.slug)
  const [selected, select, creating, create] = useSelectedItem()
  const tree = useResourceTree(project.slug, CLASS, i18n.language.split("-")[0])
  const move = useTreeMove(project, tree.data)
  const loading = <Spinner aria-label={t("common.loading")} />
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ViewSwitch kind="classes" value={view} onChange={setView} />
        <NewResourceButton project={project} type={CLASS} onCreate={create} />
      </div>
      {tree.isLoading && loading}
      {tree.error && <ProblemAlert problem={toProblem(tree.error)} />}
      {view === "list" && <MoveFeedback notice={move.notice} mutation={move.mutation} />}
      {view === "list" && tree.data && <ResourceTree tree={tree.data} selected={selected} onSelect={select} label={t("resources.classTree")}
        {...move.treeProps} />}
      {view === "graph" && tree.data && (
        <Suspense fallback={loading}><ClassGraph project={project} tree={tree.data} selected={selected} onSelect={select} /></Suspense>
      )}
      <ResourceDetail project={project} tree={tree.data} localId={selected} onSelect={select} creating={creating} onCreate={create}
        onDirtyChange={move.setDirty} />
    </div>
  )
}
