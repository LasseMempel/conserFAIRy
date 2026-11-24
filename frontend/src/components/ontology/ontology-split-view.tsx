import { lazy, Suspense, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Spinner } from "@/components/ui/spinner"
import type { OntologyView } from "@/hooks/use-ontology-view"
import type { ReusingProject } from "@/hooks/use-reuse"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import type { Tree } from "@/lib/tree"

// The graph library is loaded only when the graph is shown, so it stays out of the main bundle.
const ClassGraph = lazy(() => import("@/components/ontology/class-graph").then((m) => ({ default: m.ClassGraph })))

type Props = {
  list: ReactNode
  project: ReusingProject
  /** The class hierarchy; the graph waits for it. */
  classes?: Tree
  view: OntologyView
  options: GraphOptions
  /** The property whose edges stand out (properties page, D3). */
  highlight?: string | null
}

/** The classes or properties as a table with the class graph beside it (WP-129 D1, D3), one selection (`view`) for both: a choice
 * in the table focuses the graph, a click on a class selects it; on narrow screens the graph comes below the table. */
export function OntologySplitView({ list, project, classes, view, options, highlight = null }: Props) {
  const { t } = useTranslation()
  const loading = <Spinner aria-label={t("common.loading")} />
  const graph = classes && {
    project,
    tree: classes,
    selected: view.selected,
    onSelect: view.select,
    onCreate: view.create,
    blocked: view.dirty,
    onRelation: view.newProperty,
    options,
    focus: view.focus,
    highlight,
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0">{list}</div>
      <div className="min-w-0">
        {graph ? (
          <Suspense fallback={loading}>
            <ClassGraph {...graph} />
          </Suspense>
        ) : (
          loading
        )}
      </div>
    </div>
  )
}
