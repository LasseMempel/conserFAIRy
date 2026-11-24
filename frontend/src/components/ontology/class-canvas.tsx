import "./class-graph.css"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { Connection as FlowConnection } from "@xyflow/react"
import { GraphCanvas } from "@/components/graph/graph-canvas"
import { flowEdges, flowNodes, type Callbacks, type EdgeExtras } from "@/components/ontology/class-graph-flow"
import { ClassNode } from "@/components/ontology/class-node"
import type { ShownGraph } from "@/lib/graph-focus"
import { layoutGraph } from "@/lib/graph-layout"
import type { GraphEdge, GraphNode } from "@/lib/ontology-graph"

const NODE_TYPES = { class: ClassNode }

type Props = {
  shown: ShownGraph<GraphNode, GraphEdge>
  selected: string | null
  callbacks: Callbacks
  extras: EdgeExtras
  valid: (connection: Pick<FlowConnection, "source" | "target">) => boolean
  onConnect: (connection: FlowConnection) => void
  /** A click or right-click on an edge, with the pointer's place for its menu (WP-191). */
  onEdge: (id: string, at: { x: number; y: number }) => void
  /** Right-click or a long press on a class. */
  onNode: (id: string, at: { x: number; y: number }) => void
}

/** The shown part of the class graph on the canvas: laid out by dagre (once per shown part), class nodes, connecting by drag. */
export function ClassCanvas({ shown, selected, callbacks, extras, valid, onConnect, onEdge, onNode }: Props) {
  const { t } = useTranslation()
  const positions = useMemo(() => layoutGraph(shown, callbacks.editable), [shown, callbacks.editable])
  return (
    <GraphCanvas
      className="cfy-graph"
      label={t("ontology.graph.label")}
      nodes={flowNodes(shown, positions, callbacks, selected)}
      edges={flowEdges(shown, t("ontology.graph.kindOf"), extras)}
      nodeTypes={NODE_TYPES}
      nodesConnectable={callbacks.editable}
      isValidConnection={valid}
      onConnect={onConnect}
      onNodeMenu={onNode}
      onEdgeClick={(event, e) => onEdge(e.id, { x: event.clientX, y: event.clientY })}
      onEdgeContextMenu={(event, e) => {
        event.preventDefault()
        onEdge(e.id, { x: event.clientX, y: event.clientY })
      }}
    />
  )
}
