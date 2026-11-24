import dagre from "@dagrejs/dagre"
import { isOwn, type GraphEdge, type GraphNode, type OntologyGraph } from "@/lib/ontology-graph"

export type LayoutBox = { x: number; y: number; width: number; height: number }

const NODE_WIDTH = 220
const LINE = 20
/** Padding and border around the label (`class-node.tsx`). */
const FRAME = 18
/** About as many characters as fit on one label line of a node (text-sm, minus padding). */
const CHARS_PER_LINE = 21
/** The label wraps to at most this many lines, then it is cut (`line-clamp-2` in `class-node.tsx`). */
export const LABEL_LINES = 2

/** The kinds whose label starts with an icon (`class-node.tsx`, WP-193 D2); the icon takes about two characters of the line. */
export function hasKindIcon(node: Pick<GraphNode, "kind">): boolean {
  return node.kind === "term" || node.kind === "builtOn"
}
const ICON_CHARS = 2

/** Label lines of a node, estimated by wrapping at spaces (a word longer than a line breaks): 1 or `LABEL_LINES`. `perLine`: the
 * characters that fit on a line (fewer beside an icon). */
export function labelLines(label: string, perLine = CHARS_PER_LINE): number {
  let lines = 1
  let used = 0
  for (const { length } of label.split(/\s+/).filter(Boolean)) {
    if (used && used + 1 + length <= perLine) {
      used += 1 + length
      continue
    }
    if (used) lines += 1
    lines += Math.ceil(length / perLine) - 1
    used = length % perLine || perLine
  }
  return Math.min(lines, LABEL_LINES)
}

/** The "+ value" button below the values (`class-node.tsx`): its height and the gap above it. */
const VALUE_LINE = 28

/** Node height: the label lines (beside its kind's icon) plus one line per attribute (at most four, then "+n"), plus the "+ value"
 * line (`value`, WP-128). */
export function nodeHeight(node: GraphNode, value = false): number {
  const attributes = Math.min(node.attributes.length, 5)
  const perLine = CHARS_PER_LINE - (hasKindIcon(node) ? ICON_CHARS : 0)
  return (
    FRAME + labelLines(node.label, perLine) * LINE + (attributes ? 4 + attributes * LINE : 0) + (value ? VALUE_LINE : 0)
  )
}

/** Whether a node carries "+ value": own classes, for editors (`editable`); the same rule sizes the node and draws the button. */
export function hasValueButton(node: GraphNode, editable: boolean): boolean {
  return editable && isOwn(node)
}

/** Gaps from the node sizes (WP-193): side by side a quarter of a node apart, ranks three label lines apart; edges keep apart too. */
const SPACING = { nodesep: NODE_WIDTH / 4, ranksep: 3 * LINE, edgesep: LINE }
/** A relation's label plate (`flowEdges`: text-xs, 6/3 px padding): about 6.5 px per character, at most a node wide. */
const LABEL_CHAR = 6.5
const LABEL_PAD = 12

/** The room dagre keeps free for an edge's label, so labels get their own place between the ranks instead of lying on a class. */
function labelBox(edge: GraphEdge): { width?: number; height?: number; labelpos?: "c" } {
  if (!edge.label) return {}
  return { width: Math.min(NODE_WIDTH, edge.label.length * LABEL_CHAR + LABEL_PAD), height: LINE, labelpos: "c" }
}

/** Positions by dagre (parents above their children) with the real node sizes (`nodeHeight`, `NODE_WIDTH`), so no two boxes overlap;
 * nothing is stored, a dragged node stays moved for the session only. `editable`: own classes carry "+ value" (`hasValueButton`). */
export function layoutGraph(graph: OntologyGraph, editable = false): Map<string, LayoutBox> {
  const g = new dagre.graphlib.Graph({ multigraph: true })
  g.setGraph({ rankdir: "BT", ...SPACING })
  g.setDefaultEdgeLabel(() => ({}))
  for (const node of graph.nodes)
    g.setNode(node.id, { width: NODE_WIDTH, height: nodeHeight(node, hasValueButton(node, editable)) })
  for (const edge of graph.edges) g.setEdge(edge.source, edge.target, labelBox(edge), edge.id)
  dagre.layout(g)
  const positions = new Map<string, LayoutBox>()
  for (const node of graph.nodes) {
    const { x, y, width, height } = g.node(node.id)
    positions.set(node.id, { x: x - width / 2, y: y - height / 2, width, height })
  }
  return positions
}
