import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { MarkerType, Position, type Edge, type NodeHandle } from "@xyflow/react"
import type { MenuAction } from "@/components/graph/context-menu"
import { GraphCanvas } from "@/components/graph/graph-canvas"
import { EntryNodeView, LeafNodeView, type EntryFlowNode, type LeafFlowNode } from "@/components/records/entry-node"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { NODE_WIDTH, placeGraph, type EntryGraph, type EntryLine, type Leaf } from "@/lib/entry-graph"
import { pickLang } from "@/lib/lang"
import { LINK_KEYS, type LinkKey } from "@/lib/records"

const NODE_TYPES = { entry: EntryNodeView, leaf: LeafNodeView }
/** Fixed sizes (name on two lines and one line of marks; a leaf on three lines), so the canvas draws nodes and lines without
 * measuring them first (as `class-graph-flow.ts` does). */
const ENTRY_HEIGHT = 76
const LEAF = { width: 150, height: 56 }
/** Lines point from the thing that says so to what it names; read-only, so they are neither focusable nor selectable. */
const ARROW = { type: MarkerType.ArrowClosed, color: "var(--muted-foreground)", width: 16, height: 16 }
const STILL = { focusable: false, selectable: false }

/** Both handles in the middle: lines run centre to centre, whatever side the neighbour is on. */
function centre(width: number, height: number): NodeHandle[] {
  const at = { x: width / 2, y: height / 2, width: 1, height: 1 }
  return [
    { type: "source", position: Position.Bottom, ...at },
    { type: "target", position: Position.Top, ...at },
  ]
}

type Props = {
  graph: EntryGraph
  /** The node in the middle; null for a whole project (no leaves). */
  focus: string | null
  leaves: Leaf[]
  onFocus: (id: string) => void
  actionsFor: (id: string) => MenuAction[]
}

/** A line's words: the ontology label, else the built-in name (same as, broader …) in the UI language; never the property's address. */
function useLineName(): (line: EntryLine) => string | undefined {
  const { t, i18n } = useTranslation()
  const property = usePropertyLabel()
  return (line) => {
    const label = pickLang(line.label, i18n.language)?.text
    if (label) return label
    if (!line.name) return undefined
    return LINK_KEYS.includes(line.name as LinkKey) ? t(`sameAs.${line.name as LinkKey}`) : property(line.name)
  }
}

/** The documentation graph on the canvas (WP-231): the focus in the middle with its plain values as leaves, its neighbours around it,
 * or a whole project without a middle (WP-234); read-only (no connecting by drag). */
export function EntryCanvas({ graph, focus, leaves: all, onFocus, actionsFor }: Props) {
  const { t } = useTranslation()
  const leaves = focus === null ? [] : all
  const lineName = useLineName()
  const placed = useMemo(() => placeGraph(graph, focus, leaves.length), [graph, focus, leaves.length])
  const entries: EntryFlowNode[] = graph.nodes.map((node) => {
    const at = placed.places.get(node.id) ?? { x: 0, y: 0 }
    const data = { node, focused: node.id === focus, onFocus, actions: actionsFor(node.id) }
    const position = { x: at.x - NODE_WIDTH / 2, y: at.y - ENTRY_HEIGHT / 2 }
    const size = { width: NODE_WIDTH, height: ENTRY_HEIGHT, handles: centre(NODE_WIDTH, ENTRY_HEIGHT) }
    return { id: node.id, type: "entry", position, ...size, data }
  })
  const leafNodes: LeafFlowNode[] = leaves.map((leaf, i) => ({
    id: `leaf:${i}`,
    type: "leaf",
    position: { x: placed.leaves[i].x - LEAF.width / 2, y: placed.leaves[i].y - LEAF.height / 2 },
    ...LEAF,
    handles: centre(LEAF.width, LEAF.height),
    data: { leaf },
  }))
  const edges: Edge[] = [
    ...graph.edges.map((line) => ({
      id: line.id,
      source: line.source,
      target: line.target,
      label: lineName(line),
      markerEnd: ARROW,
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 4,
      ...STILL,
    })),
    ...leaves.map((_, i) => ({
      id: `leaf:${i}`,
      source: focus ?? "",
      target: `leaf:${i}`,
      className: "opacity-40",
      ...STILL,
    })),
  ]
  return (
    <GraphCanvas
      label={t("recordGraph.label")}
      nodes={[...entries, ...leafNodes]}
      edges={edges}
      nodeTypes={NODE_TYPES}
      nodesConnectable={false}
    />
  )
}
