import "@xyflow/react/dist/style.css"
import "./class-graph.css"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Controls, ReactFlow, type Connection as FlowConnection, type NodeChange } from "@xyflow/react"
import type { ProjectOut } from "@/api/app/types.gen"
import { flowEdges, flowLabels, flowNodes, type Moved } from "@/components/ontology/class-graph-flow"
import { ClassNode, type ClassFlowNode } from "@/components/ontology/class-node"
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
import { NODE_CAP, type GraphEdge } from "@/lib/ontology-graph"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import type { Tree } from "@/lib/tree"

const NODE_TYPES = { class: ClassNode }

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

/** The classes around a chosen class as a graph (WP-054): starts at `selected`, else at the roots; "show more" on a node adds its
 * neighbourhood; at most `NODE_CAP` nodes. Same caches as the class tree and the property table, so edits re-render it. Editors
 * connect classes by dragging and remove edges they own (WP-118, `useGraphEdit`); "+ value" on a class starts a new property that
 * applies to it (WP-128). Properties without "applies to" are listed beside the graph. */
export function ClassGraph({ project, tree, selected, onSelect, blocked, onRelation, options }: Props) {
  const { t, i18n } = useTranslation()
  const [focus, setFocus] = useState<string[]>(() => (selected && tree.nodes.has(selected) ? [selected] : tree.roots))
  const [moved, setMoved] = useState<Moved>({})
  const [connection, setConnection] = useState<Connection | null>(null)
  const [edge, setEdge] = useState<GraphEdge | null>(null)
  const lang = i18n.language.split("-")[0]
  const edit = useGraphEdit(project, tree, blocked)
  const shown = useClassGraph(project.slug, tree, focus, lang, options, edit.editable)
  const { graph, positions, relations, general, error } = shown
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
  const onExpand = (id: string) => setFocus((current) => (current.includes(id) ? current : [...current, id]))
  const onNodesChange = (changes: NodeChange<ClassFlowNode>[]) => {
    const dragged = changes.flatMap((c) => (c.type === "position" && c.position ? [[c.id, c.position] as const] : []))
    if (dragged.length) setMoved((current) => ({ ...current, ...Object.fromEntries(dragged) }))
  }
  if (error) return <ProblemAlert problem={toProblem(error)} />
  if (!graph || !positions) return <Spinner aria-label={t("common.loading")} />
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
      {graph.truncated && (
        <p className="text-sm text-muted-foreground" role="status">
          {t("ontology.graph.truncated", { count: NODE_CAP })}
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div
          className="h-[32rem] overflow-hidden rounded-md border"
          role="region"
          aria-label={t("ontology.graph.label")}
        >
          <ReactFlow
            className="cfy-graph"
            edges={flowEdges(graph, t("ontology.graph.kindOf"))}
            nodeTypes={NODE_TYPES}
            nodes={flowNodes(
              graph,
              positions,
              moved,
              {
                onOpen: onSelect,
                onExpand,
                onValue,
                canStart: edit.canStart,
                canEnd: edit.canEnd,
                editable: edit.editable,
              },
              selected
            )}
            onNodesChange={onNodesChange}
            nodesConnectable={edit.editable}
            isValidConnection={valid}
            onConnect={onConnect}
            onEdgeClick={(_, e) => onEdgeClick(e.id)}
            elementsSelectable={false}
            fitView
            minZoom={0.1}
            ariaLabelConfig={flowLabels(t)}
          >
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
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
