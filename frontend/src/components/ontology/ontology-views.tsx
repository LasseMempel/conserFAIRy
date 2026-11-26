import { lazy, Suspense, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Spinner } from "@/components/ui/spinner"
import { ViewSwitch } from "@/components/resources/view-switch"
import type { OntologyView } from "@/hooks/use-ontology-view"
import type { ReusingProject } from "@/hooks/use-reuse"
import { useView } from "@/hooks/use-view"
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
  /** The property whose edges stand out (properties page, WP-129 D3). */
  highlight?: string | null
}

/** The classes or properties as the class graph or as a table, one at a time at full width (WP-226), chosen with the view switch and
 * remembered per project for both pages (D1, graph first: D2). One selection (`view`) for both: a choice in the table is the graph's
 * first focus once it is shown, a class clicked in the graph is the selected row. */
export function OntologyViews({ list, project, classes, view, options, highlight = null }: Props) {
  const { t } = useTranslation()
  const [shown, setShown] = useView("model", project.slug)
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
    <div className="grid gap-3">
      <ViewSwitch kind="model" value={shown} onChange={setShown} />
      {shown === "table" && <div className="min-w-0">{list}</div>}
      {shown === "graph" && (
        <div className="min-w-0">
          {graph ? (
            <Suspense fallback={loading}>
              <ClassGraph {...graph} />
            </Suspense>
          ) : (
            loading
          )}
        </div>
      )}
    </div>
  )
}
