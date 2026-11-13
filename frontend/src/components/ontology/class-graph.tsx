import "@xyflow/react/dist/style.css"
import "./class-graph.css"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Background, Controls, MarkerType, Position, ReactFlow, type Edge, type NodeChange, type NodeHandle } from "@xyflow/react"
import type { ProjectOut } from "@/api/app/types.gen"
import { ClassNode, type ClassFlowNode, type ClassNodeData } from "@/components/ontology/class-node"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { useClassGraph } from "@/hooks/use-class-graph"
import { toProblem } from "@/lib/api-errors"
import { NODE_CAP, type LayoutBox, type OntologyGraph } from "@/lib/ontology-graph"
import type { Tree } from "@/lib/tree"

const NODE_TYPES = { class: ClassNode }

/** Handles at known places (outgoing on top, incoming at the bottom), so edges are drawn before the browser measures the nodes. */
function handlesOf(width: number, height: number): NodeHandle[] {
  return [
    { type: "source", position: Position.Top, x: width / 2, y: 0, width: 1, height: 1 },
    { type: "target", position: Position.Bottom, x: width / 2, y: height, width: 1, height: 1 },
  ]
}

type Props = { project: ProjectOut; tree: Tree; selected: string | null; onSelect: (localId: string) => void }

function Legend() {
  const { t } = useTranslation()
  const line = "inline-block w-8 border-t-2 border-muted-foreground align-middle"
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label={t("ontology.graph.legend")}>
      <div className="flex items-center gap-1.5"><dt className={line} aria-hidden="true" /><dd>{t("ontology.graph.legendKindOf")}</dd></div>
      <div className="flex items-center gap-1.5"><dt className={`${line} border-dashed`} aria-hidden="true" /><dd>{t("ontology.graph.legendRelation")}</dd></div>
      <div className="flex items-center gap-1.5">
        <dt className="inline-block h-3 w-5 rounded-sm border border-dashed bg-muted" aria-hidden="true" /><dd>{t("ontology.graph.legendForeign")}</dd>
      </div>
    </dl>
  )
}

/** React Flow edges: "is a kind of" solid, relations dashed with the property's label; arrows point to the parent / the range. */
function flowEdges(graph: OntologyGraph, kindOf: string): Edge[] {
  return graph.edges.map((edge) => ({
    id: edge.id, source: edge.source, target: edge.target, label: edge.label ?? undefined, ariaLabel: edge.label ?? kindOf,
    markerEnd: { type: MarkerType.ArrowClosed, color: "var(--muted-foreground)" },
    style: edge.kind === "relation" ? { strokeDasharray: "6 4" } : undefined,
    focusable: false, selectable: false,
  }))
}

type Moved = Record<string, { x: number; y: number }>

/** React Flow nodes at their layout place, or where the user dragged them in this session (positions are never stored). */
function flowNodes(graph: OntologyGraph, positions: Map<string, LayoutBox>, moved: Moved, data: Omit<ClassNodeData, "node" | "selected">,
  selected: string | null): ClassFlowNode[] {
  return graph.nodes.map((node) => {
    const { x, y, width, height } = positions.get(node.id)!
    return {
      id: node.id, type: "class", position: moved[node.id] ?? { x, y }, width, height, handles: handlesOf(width, height),
      connectable: false, selectable: false, data: { ...data, node, selected: node.id === selected },
    }
  })
}

/** The classes around a chosen class as a read-only graph (WP-054): starts at `selected`, else at the roots; "show more" on a node adds
 * its neighbourhood; at most `NODE_CAP` nodes. Same caches as the class tree and the property table, so edits re-render it. */
export function ClassGraph({ project, tree, selected, onSelect }: Props) {
  const { t, i18n } = useTranslation()
  const [focus, setFocus] = useState<string[]>(() => (selected && tree.nodes.has(selected) ? [selected] : tree.roots))
  const [moved, setMoved] = useState<Moved>({})
  const { graph, positions, error } = useClassGraph(project.slug, tree, focus, i18n.language.split("-")[0])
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
      {graph.truncated && <p className="text-sm text-muted-foreground" role="status">{t("ontology.graph.truncated", { count: NODE_CAP })}</p>}
      <div className="h-[32rem] overflow-hidden rounded-md border" role="region" aria-label={t("ontology.graph.label")}>
        <ReactFlow className="cfy-graph" nodes={flowNodes(graph, positions, moved, { onOpen: onSelect, onExpand }, selected)}
          edges={flowEdges(graph, t("ontology.graph.kindOf"))} nodeTypes={NODE_TYPES} onNodesChange={onNodesChange}
          nodesConnectable={false} elementsSelectable={false} fitView minZoom={0.1}
          ariaLabelConfig={{
            "controls.ariaLabel": t("ontology.graph.controls"), "controls.zoomIn.ariaLabel": t("ontology.graph.zoomIn"),
            "controls.zoomOut.ariaLabel": t("ontology.graph.zoomOut"), "controls.fitView.ariaLabel": t("ontology.graph.fitView"),
          }}>
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  )
}
