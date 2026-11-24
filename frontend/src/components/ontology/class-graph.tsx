import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { Connection as FlowConnection } from "@xyflow/react"
import type { ProjectOut } from "@/api/app/types.gen"
import { GraphView } from "@/components/graph/graph-view"
import { ClassCanvas } from "@/components/ontology/class-canvas"
import { GeneralProperties } from "@/components/ontology/general-properties"
import { GraphLegend } from "@/components/ontology/graph-legend"
import { ConnectDialog, EdgeDialog } from "@/components/ontology/graph-dialogs"
import { ProblemAlert } from "@/components/problem-alert"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Spinner } from "@/components/ui/spinner"
import { useClassGraph } from "@/hooks/use-class-graph"
import { refOf, useGraphEdit, type Connection } from "@/hooks/use-graph-edit"
import { toProblem } from "@/lib/api-errors"
import { pickLang, type LangMap } from "@/lib/lang"
import { NODE_CAP, type GraphEdge, type GraphNode } from "@/lib/ontology-graph"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import type { Tree } from "@/lib/tree"

/** A focus follows relations only (WP-178 D1); "is a kind of" is drawn between shown classes but pulls in no parents. */
const followsRelation = (edge: GraphEdge) => edge.kind === "relation"
/** The search finds the classes that can be opened (D2: those the switches leave in), not targets outside the project. */
const openable = (node: GraphNode) => !node.foreign

type Props = {
  project: ProjectOut
  tree: Tree
  selected: string | null
  onSelect: (localId: string) => void
  /** The class whose edit form has unsaved changes: no connection starts from it (WP-118). */
  blocked: string | null
  /** "New relation from A to B": opens the form of a new relation with these values (domain A, range B). */
  onRelation: (values: Record<string, unknown>) => void
  /** What is left out (WP-128): entries no longer in use, classes of built-on data models. */
  options: GraphOptions
}

/** The classes as a graph (WP-054) on the shared graph view (WP-178): focused on the selected class with what its relations reach,
 * else all (at most `NODE_CAP`); a breadcrumb, "show all" and a search move the focus. Same caches as the class tree and the property
 * table, so edits re-render it. Editors connect classes by dragging and remove edges they own (WP-118, `useGraphEdit`); "+ value" on a
 * class starts a new property that applies to it (WP-128). Properties without "applies to" are listed beside the graph. */
export function ClassGraph({ project, tree, selected, onSelect, blocked, onRelation, options }: Props) {
  const { t, i18n } = useTranslation()
  const [connection, setConnection] = useState<Connection | null>(null)
  const [edge, setEdge] = useState<GraphEdge | null>(null)
  const lang = i18n.language.split("-")[0]
  const edit = useGraphEdit(project, tree, blocked)
  const { graph, relations, general, error } = useClassGraph(project.slug, tree, lang, options)
  const own = relations.flatMap((r) =>
    r.local_id && edit.canRelate(r.local_id)
      ? [{ id: r.local_id, label: pickLang(r.data.label as LangMap | undefined, lang)?.text ?? r.local_id }]
      : []
  )
  const nodeOf = (id: string) => graph?.nodes.find((n) => n.id === id)
  const valid = ({ source, target }: Pick<FlowConnection, "source" | "target">) => {
    const [from, to] = [nodeOf(source), nodeOf(target)]
    return Boolean(from && to && from.id !== to.id && edit.canStart(from) && edit.canEnd(to))
  }
  const onConnect = (c: FlowConnection) => {
    if (valid(c)) setConnection({ source: nodeOf(c.source)!, target: nodeOf(c.target)! })
  }
  /** A relation can always be opened; "is a kind of" only offers removal, so it opens nothing where that is not allowed. */
  const onEdgeClick = (id: string) => {
    const found = graph?.edges.find((g) => g.id === id)
    if (found && (found.property || edit.canRemove(found))) setEdge(found)
  }
  const onValue = (id: string) => {
    const node = nodeOf(id)
    if (node && edit.canStart(node)) onRelation({ domain: [refOf(node)] })
  }
  const callbacks = { onOpen: onSelect, onValue, canStart: edit.canStart, canEnd: edit.canEnd, editable: edit.editable }
  if (error) return <ProblemAlert problem={toProblem(error)} />
  if (!graph) return <Spinner aria-label={t("common.loading")} />
  if (!graph.nodes.length) return <p className="text-sm text-muted-foreground">{t("ontology.graph.empty")}</p>
  return (
    <div className="grid gap-2">
      <GraphLegend />
      <MoveFeedback notice={edit.notice} mutation={edit.mutation} />
      {edit.refusal && (
        <Alert variant="destructive">
          <AlertDescription>{edit.refusal}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <GraphView
          graph={graph}
          follows={followsRelation}
          cap={NODE_CAP}
          selected={selected}
          onSelect={onSelect}
          searchable={openable}
          truncated={t("ontology.graph.truncated", { count: NODE_CAP })}
        >
          {(shown) => (
            <ClassCanvas
              shown={shown}
              selected={selected}
              callbacks={callbacks}
              valid={valid}
              onConnect={onConnect}
              onEdgeClick={onEdgeClick}
            />
          )}
        </GraphView>
        <GeneralProperties items={general} onOpen={onSelect} />
      </div>
      {connection && (
        <ConnectDialog
          connection={connection}
          relations={own}
          onClose={() => setConnection(null)}
          onKindOf={() => edit.kindOf(connection)}
          onRelation={() => onRelation({ domain: [refOf(connection.source)], range: [refOf(connection.target)] })}
          onExisting={(relation) => edit.relate(connection, relation)}
        />
      )}
      {edge && (
        <EdgeDialog
          edge={edge}
          source={nodeOf(edge.source)?.label ?? edge.source}
          target={nodeOf(edge.target)?.label ?? edge.target}
          onRemove={edit.canRemove(edge) ? (end) => edit.remove(edge, end) : null}
          onOpen={onSelect}
          onClose={() => setEdge(null)}
        />
      )}
    </div>
  )
}
