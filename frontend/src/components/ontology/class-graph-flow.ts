import type { TFunction } from "i18next"
import { MarkerType, Position, type Edge, type NodeHandle } from "@xyflow/react"
import type { ClassFlowNode, ClassNodeData } from "@/components/ontology/class-node"
import { hasValueButton, type LayoutBox } from "@/lib/graph-layout"
import type { GraphNode, OntologyGraph } from "@/lib/ontology-graph"

/** Handles at known places (outgoing on top, incoming at the bottom), so edges are drawn before the browser measures the nodes. */
function handlesOf(width: number, height: number): NodeHandle[] {
  return [
    { type: "source", position: Position.Top, x: width / 2, y: 0, width: 1, height: 1 },
    { type: "target", position: Position.Bottom, x: width / 2, y: height, width: 1, height: 1 },
  ]
}

const ARROW = { color: "var(--muted-foreground)", width: 16, height: 16 }

/** React Flow edges, told apart by line and arrow, not colour (WP-127): "is a kind of" solid with a closed arrow to the parent,
 * relations dashed with an open arrow to the range and the property's label on a plate. */
export function flowEdges(graph: OntologyGraph, kindOf: string): Edge[] {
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

export type Moved = Record<string, { x: number; y: number }>

/** What a node may start or end, and the callbacks it passes on to `ClassNode`. */
export type Callbacks = Pick<ClassNodeData, "onOpen" | "onExpand" | "onValue"> & {
  canStart: (node: GraphNode) => boolean
  canEnd: (node: GraphNode) => boolean
  /** The user may change the ontology: own classes carry "+ value" (`hasValueButton`, as in the layout). */
  editable: boolean
}

/** React Flow nodes at their layout place, or where the user dragged them in this session (positions are never stored). */
export function flowNodes(
  graph: OntologyGraph,
  positions: Map<string, LayoutBox>,
  moved: Moved,
  { canStart, canEnd, editable, ...data }: Callbacks,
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
      data: { ...data, node, start, end, value: hasValueButton(node, editable), selected: node.id === selected },
    }
  })
}

/** What React Flow reads out for its zoom controls. */
export function flowLabels(t: TFunction) {
  return {
    "controls.ariaLabel": t("ontology.graph.controls"),
    "controls.zoomIn.ariaLabel": t("ontology.graph.zoomIn"),
    "controls.zoomOut.ariaLabel": t("ontology.graph.zoomOut"),
    "controls.fitView.ariaLabel": t("ontology.graph.fitView"),
  }
}
