import "@xyflow/react/dist/style.css"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  Controls,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodeMouseHandler,
  type ReactFlowProps,
} from "@xyflow/react"
import { useLongPress } from "@/hooks/use-long-press"

type Moved = Record<string, { x: number; y: number }>

type Props<N extends Node> = Omit<ReactFlowProps<N, Edge>, "nodes" | "onNodesChange"> & {
  /** The accessible name of the canvas region. */
  label: string
  /** Nodes at their layout place. */
  nodes: N[]
  /** Right-click or a long press on a node, with the point where its menu opens (WP-191). */
  onNodeMenu?: (id: string, at: { x: number; y: number }) => void
}

/** The React Flow canvas of `GraphView`: fits the shown part on mount, zoom controls; a dragged node stays where the user put it
 * until the canvas remounts (positions are never stored). One handler serves every node's menu, so a large graph mounts no menu per
 * node. */
export function GraphCanvas<N extends Node>({ label, nodes, onNodeMenu, ...flow }: Props<N>) {
  const { t } = useTranslation()
  const [moved, setMoved] = useState<Moved>({})
  const onNodesChange = (changes: NodeChange<N>[]) => {
    const dragged = changes.flatMap((c) => (c.type === "position" && c.position ? [[c.id, c.position] as const] : []))
    if (dragged.length) setMoved((current) => ({ ...current, ...Object.fromEntries(dragged) }))
  }
  const onContextMenu: NodeMouseHandler<N> | undefined =
    onNodeMenu &&
    ((event, node) => {
      event.preventDefault()
      onNodeMenu(node.id, { x: event.clientX, y: event.clientY })
    })
  const press = useLongPress((target, at) => {
    const id = target.closest(".react-flow__node")?.getAttribute("data-id")
    if (id && onNodeMenu) onNodeMenu(id, at)
  })
  return (
    <div className="h-[32rem] overflow-hidden rounded-md border" role="region" aria-label={label} {...press}>
      <ReactFlow
        nodes={nodes.map((node) => (moved[node.id] ? { ...node, position: moved[node.id] } : node))}
        onNodesChange={onNodesChange}
        onNodeContextMenu={onContextMenu}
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
