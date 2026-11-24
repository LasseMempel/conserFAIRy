import { lazy, Suspense, useState } from "react"
import { useTranslation } from "react-i18next"
import { BuildsOn } from "@/components/ontology/builds-on"
import { CheckCount, CheckHint } from "@/components/ontology/check-hint"
import { EntryFilters } from "@/components/ontology/entry-filters"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { ResourceTree } from "@/components/resources/resource-tree"
import { ViewSwitch } from "@/components/resources/view-switch"
import { CLASS, OBJECT_PROPERTY, useResourceTree } from "@/hooks/use-resources"
import { useOntologyChecks } from "@/hooks/use-ontology-checks"
import { useOntologyFilters } from "@/hooks/use-ontology-filters"
import { useBuiltOn, type ReusingProject } from "@/hooks/use-reuse"
import { useSelectedItem } from "@/hooks/use-selected-item"
import { useTreeMove } from "@/hooks/use-tree-move"
import { useView } from "@/hooks/use-view"
import { toProblem } from "@/lib/api-errors"

// The graph library is loaded only when the graph is shown, so it stays out of the main bundle.
const ClassGraph = lazy(() => import("@/components/ontology/class-graph").then((m) => ({ default: m.ClassGraph })))

/** The class hierarchy (`rdfs:subClassOf` inside the project; classes whose parents are external are roots) as a list or a graph
 * (remembered per project; editors connect classes in it, WP-118), with the detail panel; switches above both leave out entries no
 * longer in use and, in the graph, the classes of built-on data models (WP-128). */
export function ClassBrowser({ project }: { project: ReusingProject }) {
  const { t, i18n } = useTranslation()
  const [view, setView] = useView("classes", project.slug)
  const [selected, select, creating, create] = useSelectedItem()
  // "New relation" from the graph (WP-118) and "Add property" on a class (WP-124): the form starts with domain (and range); a reload
  // starts it empty.
  const [relation, setRelation] = useState<Record<string, unknown> | null>(null)
  const writing = creating?.type === OBJECT_PROPERTY && relation ? { ...creating, values: relation } : creating
  const tree = useResourceTree(project.slug, CLASS, i18n.language.split("-")[0])
  const move = useTreeMove(project, tree.data)
  const builtOn = useBuiltOn(project)
  const checks = useOntologyChecks(project.slug)
  const filters = useOntologyFilters(project, tree.data, selected, select)
  const loading = <Spinner aria-label={t("common.loading")} />
  const newProperty = (values: Record<string, unknown>) => {
    setRelation(values)
    create({ type: OBJECT_PROPERTY, parent: null })
  }
  return (
    <div className="grid gap-3">
      <BuildsOn project={project} kind="class" builtOn={builtOn} taken={(uri) => tree.data?.nodes.has(uri) ?? false} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ViewSwitch kind="classes" value={view} onChange={setView} />
        <CheckCount checks={checks} />
        <NewResourceButton project={project} type={CLASS} onCreate={create} />
      </div>
      {tree.data && <EntryFilters filters={filters} foreign={view === "graph"} />}
      {tree.isLoading && loading}
      {tree.error && <ProblemAlert problem={toProblem(tree.error)} />}
      {view === "list" && <MoveFeedback notice={move.notice} mutation={move.mutation} />}
      {view === "list" && filters.listed && (
        <ResourceTree
          tree={filters.listed}
          selected={selected}
          onSelect={select}
          label={t("resources.classTree")}
          badge={(id) => <CheckHint code={checks.codeOf(id)} short />}
          {...move.treeProps}
        />
      )}
      {view === "graph" && tree.data && (
        <Suspense fallback={loading}>
          <ClassGraph
            project={project}
            tree={tree.data}
            selected={selected}
            onSelect={select}
            onCreate={create}
            blocked={move.dirty}
            onRelation={newProperty}
            options={filters.options}
          />
        </Suspense>
      )}
      <ResourceDetail
        project={project}
        tree={tree.data}
        localId={selected}
        onSelect={select}
        creating={writing}
        onCreate={create}
        onNewProperty={newProperty}
        onDirtyChange={move.setDirty}
        inGraph={view === "graph"}
      />
    </div>
  )
}
