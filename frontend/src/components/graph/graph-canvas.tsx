import "@xyflow/react/dist/style.css"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Controls, ReactFlow, type Edge, type Node, type NodeChange, type ReactFlowProps } from "@xyflow/react"

type Moved = Record<string, { x: number; y: number }>

type Props<N extends Node> = Omit<ReactFlowProps<N, Edge>, "nodes" | "onNodesChange"> & {
  /** The accessible name of the canvas region. */
  label: string
  /** Nodes at their layout place. */
  nodes: N[]
}

/** The React Flow canvas of `GraphView`: fits the shown part on mount, zoom controls; a dragged node stays where the user put it
 * until the canvas remounts (positions are never stored). */
export function GraphCanvas<N extends Node>({ label, nodes, ...flow }: Props<N>) {
  const { t } = useTranslation()
  const [moved, setMoved] = useState<Moved>({})
  const onNodesChange = (changes: NodeChange<N>[]) => {
    const dragged = changes.flatMap((c) => (c.type === "position" && c.position ? [[c.id, c.position] as const] : []))
    if (dragged.length) setMoved((current) => ({ ...current, ...Object.fromEntries(dragged) }))
  }
  return (
    <div className="h-[32rem] overflow-hidden rounded-md border" role="region" aria-label={label}>
      <ReactFlow
        nodes={nodes.map((node) => (moved[node.id] ? { ...node, position: moved[node.id] } : node))}
        onNodesChange={onNodesChange}
        elementsSelectable={false}
        fitView
        minZoom={0.1}
        ariaLabelConfig={{
          "controls.ariaLabel": t("graph.controls"),
          "controls.zoomIn.ariaLabel": t("graph.zoomIn"),
          "controls.zoomOut.ariaLabel": t("graph.zoomOut"),
          "controls.fitView.ariaLabel": t("graph.fitView"),
        }}
        {...flow}
      >
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
