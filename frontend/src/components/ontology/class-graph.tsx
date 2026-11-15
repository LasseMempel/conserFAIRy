import "@xyflow/react/dist/style.css"
import "./class-graph.css"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  type Connection as FlowConnection,
  type Edge,
  type NodeChange,
  type NodeHandle,
} from "@xyflow/react"
import type { ProjectOut } from "@/api/app/types.gen"
import { ClassNode, type ClassFlowNode, type ClassNodeData } from "@/components/ontology/class-node"
import { ConnectDialog, EdgeDialog } from "@/components/ontology/graph-dialogs"
import { ProblemAlert } from "@/components/problem-alert"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Spinner } from "@/components/ui/spinner"
import { useClassGraph } from "@/hooks/use-class-graph"
import { refOf, useGraphEdit, type Connection } from "@/hooks/use-graph-edit"
import { toProblem } from "@/lib/api-errors"
import { pickLang, type LangMap } from "@/lib/lang"
import type { LayoutBox } from "@/lib/graph-layout"
import { NODE_CAP, type GraphEdge, type GraphNode, type OntologyGraph } from "@/lib/ontology-graph"
import type { Tree } from "@/lib/tree"

const NODE_TYPES = { class: ClassNode }

/** Handles at known places (outgoing on top, incoming at the bottom), so edges are drawn before the browser measures the nodes. */
function handlesOf(width: number, height: number): NodeHandle[] {
  return [
    { type: "source", position: Position.Top, x: width / 2, y: 0, width: 1, height: 1 },
    { type: "target", position: Position.Bottom, x: width / 2, y: height, width: 1, height: 1 },
  ]
}

type Props = {
  project: ProjectOut
  tree: Tree
  selected: string | null
  onSelect: (localId: string) => void
  /** The class whose edit form has unsaved changes: no connection starts from it (WP-118). */
  blocked: string | null
  /** "New relation from A to B": opens the form of a new relation with these values (domain A, range B). */
  onRelation: (values: Record<string, unknown>) => void
}

/** A short line with its arrowhead as in the graph: closed for "is a kind of", open and dashed for relations. */
function LegendLine({ kind }: { kind: GraphEdge["kind"] }) {
  return (
    <svg className="h-3 w-9 text-muted-foreground" viewBox="0 0 36 12" aria-hidden="true">
      <line
        x1="1"
        y1="6"
        x2="28"
        y2="6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray={kind === "relation" ? "4 3" : undefined}
      />
      {kind === "kindOf" ? (
        <path d="M27 1 L35 6 L27 11 Z" fill="currentColor" />
      ) : (
        <path d="M28 1 L35 6 L28 11" fill="none" stroke="currentColor" strokeWidth="1.5" />
      )}
    </svg>
  )
}

function Legend() {
  const { t } = useTranslation()
  return (
    <dl
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      aria-label={t("ontology.graph.legend")}
    >
      <div className="flex items-center gap-1.5">
        <dt>
          <LegendLine kind="kindOf" />
        </dt>
        <dd>{t("ontology.graph.legendKindOf")}</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt>
          <LegendLine kind="relation" />
        </dt>
        <dd>{t("ontology.graph.legendRelation")}</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="inline-block h-3 w-5 rounded-md border border-dashed bg-muted" aria-hidden="true" />
        <dd>{t("ontology.graph.legendForeign")}</dd>
      </div>
    </dl>
  )
}

const ARROW = { color: "var(--muted-foreground)", width: 16, height: 16 }

/** React Flow edges, told apart by line and arrow, not colour (WP-127): "is a kind of" solid with a closed arrow to the parent,
 * relations dashed with an open arrow to the range and the property's label on a plate. */
function flowEdges(graph: OntologyGraph, kindOf: string): Edge[] {
  return graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label ?? undefined,
    ariaLabel: edge.label ?? kindOf,
    markerEnd: { ...ARROW, type: edge.kind === "relation" ? MarkerType.Arrow : MarkerType.ArrowClosed },
    style: edge.kind === "relation" ? { strokeDasharray: "6 4", strokeWidth: 1.5 } : { strokeWidth: 1.5 },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
    focusable: false,
    selectable: false,
  }))
}

type Moved = Record<string, { x: number; y: number }>

/** React Flow nodes at their layout place, or where the user dragged them in this session (positions are never stored). */
type Callbacks = Pick<ClassNodeData, "onOpen" | "onExpand"> & {
  canStart: (node: GraphNode) => boolean
  canEnd: (node: GraphNode) => boolean
}

function flowNodes(
  graph: OntologyGraph,
  positions: Map<string, LayoutBox>,
  moved: Moved,
  { canStart, canEnd, ...data }: Callbacks,
  selected: string | null
): ClassFlowNode[] {
  return graph.nodes.map((node) => {
    const { x, y, width, height } = positions.get(node.id)!
    const start = canStart(node)
    const end = canEnd(node)
    return {
      id: node.id,
      type: "class",
      position: moved[node.id] ?? { x, y },
      width,
      height,
      handles: handlesOf(width, height),
      connectable: start || end,
      selectable: false,
      data: { ...data, node, start, end, selected: node.id === selected },
    }
  })
}

/** The classes around a chosen class as a graph (WP-054): starts at `selected`, else at the roots; "show more" on a node adds its
 * neighbourhood; at most `NODE_CAP` nodes. Same caches as the class tree and the property table, so edits re-render it. Editors
 * connect classes by dragging and remove edges they own (WP-118, `useGraphEdit`). */
export function ClassGraph({ project, tree, selected, onSelect, blocked, onRelation }: Props) {
  const { t, i18n } = useTranslation()
  const [focus, setFocus] = useState<string[]>(() => (selected && tree.nodes.has(selected) ? [selected] : tree.roots))
  const [moved, setMoved] = useState<Moved>({})
  const [connection, setConnection] = useState<Connection | null>(null)
  const [edge, setEdge] = useState<GraphEdge | null>(null)
  const lang = i18n.language.split("-")[0]
  const { graph, positions, relations, error } = useClassGraph(project.slug, tree, focus, lang)
  const edit = useGraphEdit(project, tree, blocked)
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
      <Legend />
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
      <div className="h-[32rem] overflow-hidden rounded-md border" role="region" aria-label={t("ontology.graph.label")}>
        <ReactFlow
          className="cfy-graph"
          edges={flowEdges(graph, t("ontology.graph.kindOf"))}
          nodeTypes={NODE_TYPES}
          nodes={flowNodes(
            graph,
            positions,
            moved,
            { onOpen: onSelect, onExpand, canStart: edit.canStart, canEnd: edit.canEnd },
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
          ariaLabelConfig={{
            "controls.ariaLabel": t("ontology.graph.controls"),
            "controls.zoomIn.ariaLabel": t("ontology.graph.zoomIn"),
            "controls.zoomOut.ariaLabel": t("ontology.graph.zoomOut"),
            "controls.fitView.ariaLabel": t("ontology.graph.fitView"),
          }}
        >
          <Controls showInteractive={false} />
        </ReactFlow>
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
