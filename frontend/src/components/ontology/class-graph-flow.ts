import { createElement, Fragment, type ReactNode } from "react"
import { MarkerType, Position, type Edge, type NodeHandle } from "@xyflow/react"
import type { MenuAction } from "@/components/graph/context-menu"
import type { ClassFlowNode, ClassNodeData } from "@/components/ontology/class-node"
import { hasValueButton, type LayoutBox } from "@/lib/graph-layout"
import type { GraphEdge, GraphNode, OntologyGraph } from "@/lib/ontology-graph"

/** Handles at known places (outgoing on top, incoming at the bottom), so edges are drawn before the browser measures the nodes. */
function handlesOf(width: number, height: number): NodeHandle[] {
  return [
    { type: "source", position: Position.Top, x: width / 2, y: 0, width: 1, height: 1 },
    { type: "target", position: Position.Bottom, x: width / 2, y: height, width: 1, height: 1 },
  ]
}

const ARROW = { color: "var(--muted-foreground)", width: 16, height: 16 }

/** What the edges of relations show beyond their label (WP-129): `tooltip` the plain-words text of a property's place among the
 * others (null: none); `highlight` the property whose edges stand out (the one selected on the properties page). */
export type EdgeExtras = { tooltip?: (property: string) => string | null; highlight?: string | null }

/** The label on an edge's plate; with a tooltip, an SVG title beside the label text (React Flow draws the label in an SVG text). */
function labelOf(edge: GraphEdge, tooltip: string | null): ReactNode {
  if (!edge.label || !tooltip) return edge.label ?? undefined
  return createElement(Fragment, null, createElement("tspan", null, edge.label), createElement("title", null, tooltip))
}

/** React Flow edges, told apart by line and arrow, not colour (WP-127): "is a kind of" solid with a closed arrow to the parent,
 * relations dashed with an open arrow to the range and the property's label on a plate; the highlighted property's edges are drawn
 * thicker. */
export function flowEdges(graph: OntologyGraph, kindOf: string, { tooltip, highlight }: EdgeExtras = {}): Edge[] {
  return graph.edges.map((edge) => {
    const relation = edge.kind === "relation"
    const tip = relation && edge.property ? (tooltip?.(edge.property) ?? null) : null
    const width = relation && highlight && edge.property === highlight ? 3 : 1.5
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: labelOf(edge, tip),
      ariaLabel: [edge.label ?? kindOf, tip].filter(Boolean).join(". "),
      markerEnd: { ...ARROW, type: relation ? MarkerType.Arrow : MarkerType.ArrowClosed },
      style: relation ? { strokeDasharray: "6 4", strokeWidth: width } : { strokeWidth: width },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 4,
      focusable: false,
      selectable: false,
    }
  })
}

/** What a node may start or end, and the callbacks it passes on to `ClassNode`. */
export type Callbacks = Pick<ClassNodeData, "onOpen" | "onValue"> & {
  canStart: (node: GraphNode) => boolean
  canEnd: (node: GraphNode) => boolean
  /** The user may change the ontology: own classes carry "+ value" (`hasValueButton`, as in the layout). */
  editable: boolean
  /** A class's menu (WP-191). */
  actionsFor: (node: GraphNode) => MenuAction[]
}

/** React Flow nodes at their layout place (`GraphCanvas` keeps where the user dragged them). */
export function flowNodes(
  graph: OntologyGraph,
  positions: Map<string, LayoutBox>,
  { canStart, canEnd, editable, actionsFor, ...data }: Callbacks,
  selected: string | null
): ClassFlowNode[] {
  return graph.nodes.map((node) => {
    const { x, y, width, height } = positions.get(node.id)!
    const start = canStart(node)
    const end = canEnd(node)
    return {
      id: node.id,
      type: "class",
      position: { x, y },
      width,
      height,
      handles: handlesOf(width, height),
      connectable: start || end,
      selectable: false,
      data: {
        ...data,
        node,
        actions: actionsFor(node),
        start,
        end,
        value: hasValueButton(node, editable),
        selected: node.id === selected,
      },
    }
  })
}
