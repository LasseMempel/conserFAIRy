import dagre from "@dagrejs/dagre"
import type { GraphNode, OntologyGraph } from "@/lib/ontology-graph"

export type LayoutBox = { x: number; y: number; width: number; height: number }

const NODE_WIDTH = 220
const LINE = 20
/** Padding, border and the "show more" button around the label (`class-node.tsx`). */
const FRAME = 22
/** About as many characters as fit on one label line of a node (text-sm, minus padding and the "show more" button). */
const CHARS_PER_LINE = 18
/** The label wraps to at most this many lines, then it is cut (`line-clamp-2` in `class-node.tsx`). */
export const LABEL_LINES = 2

/** Label lines of a node, estimated by wrapping at spaces (a word longer than a line breaks): 1 or `LABEL_LINES`. */
export function labelLines(label: string): number {
  let lines = 1
  let used = 0
  for (const { length } of label.split(/\s+/).filter(Boolean)) {
    if (used && used + 1 + length <= CHARS_PER_LINE) {
      used += 1 + length
      continue
    }
    if (used) lines += 1
    lines += Math.ceil(length / CHARS_PER_LINE) - 1
    used = length % CHARS_PER_LINE || CHARS_PER_LINE
  }
  return Math.min(lines, LABEL_LINES)
}

/** Node height: the label lines plus one line per attribute (at most four, then "+n"). */
export function nodeHeight(node: GraphNode): number {
  const attributes = Math.min(node.attributes.length, 5)
  return FRAME + labelLines(node.label) * LINE + (attributes ? 4 + attributes * LINE : 0)
}

/** Positions by dagre (parents above their children); nothing is stored, a dragged node stays moved for the session only. */
export function layoutGraph(graph: OntologyGraph): Map<string, LayoutBox> {
  const g = new dagre.graphlib.Graph({ multigraph: true })
  g.setGraph({ rankdir: "BT", nodesep: 48, ranksep: 96 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const node of graph.nodes) g.setNode(node.id, { width: NODE_WIDTH, height: nodeHeight(node) })
  for (const edge of graph.edges) g.setEdge(edge.source, edge.target, {}, edge.id)
  dagre.layout(g)
  const positions = new Map<string, LayoutBox>()
  for (const node of graph.nodes) {
    const { x, y, width, height } = g.node(node.id)
    positions.set(node.id, { x: x - width / 2, y: y - height / 2, width, height })
  }
  return positions
}
