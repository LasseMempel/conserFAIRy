import { Handle, Position, type Node, type NodeProps } from "@xyflow/react"
import { useTranslation } from "react-i18next"
import { ActionMenu, type MenuAction } from "@/components/graph/context-menu"
import { Badge } from "@/components/ui/badge"
import type { EntryNode, Leaf } from "@/lib/entry-graph"
import { cn } from "@/lib/utils"

export type EntryNodeData = { node: EntryNode; focused: boolean; onFocus: (id: string) => void; actions: MenuAction[] }
export type EntryFlowNode = Node<EntryNodeData, "entry">
export type LeafFlowNode = Node<{ leaf: Leaf }, "leaf">

/** The handles sit in the middle (`entry-canvas.tsx`), invisible: lines run centre to centre. */
const CENTRE = { top: "50%", left: "50%", opacity: 0 }

/** Where an outer node lives (WP-231 Task 1), and the word for a term (glossary). */
function Marks({ node }: { node: EntryNode }) {
  const { t } = useTranslation()
  const marks = [
    node.kind === "term" && t("recordGraph.term"),
    node.place === "project" && t("recordGraph.inAnotherProject"),
    node.place === "web" && node.kind !== "address" && t("recordGraph.webAddress"),
  ].filter(Boolean)
  if (!marks.length) return null
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {marks.map((mark) => (
        <Badge key={String(mark)} variant="outline">
          {mark}
        </Badge>
      ))}
    </div>
  )
}

/** A record, term or web address: its name moves the focus there (addresses are never expanded), "⋯" holds "Open" and "Focus here". */
export function EntryNodeView({ data }: NodeProps<EntryFlowNode>) {
  const { node, focused, onFocus, actions } = data
  const { t } = useTranslation()
  const focusable = Boolean(node.slug && node.localId)
  return (
    <div
      className={cn(
        "h-full w-full overflow-hidden rounded-xl border bg-card px-3 py-2 text-sm text-card-foreground",
        node.place !== "here" && "border-dashed",
        focused && "ring-2 ring-ring"
      )}
    >
      <Handle type="target" position={Position.Top} style={CENTRE} isConnectable={false} />
      <div className="flex items-start gap-1">
        {focusable && !focused ? (
          <button
            type="button"
            className="nodrag line-clamp-2 min-w-0 flex-1 text-left font-medium break-words underline-offset-2 hover:underline"
            title={node.label}
            onClick={() => onFocus(node.id)}
          >
            {node.label}
          </button>
        ) : (
          <span
            className={cn("line-clamp-2 min-w-0 flex-1 break-words", focused ? "font-semibold" : "italic")}
            title={node.label}
          >
            {node.label}
          </span>
        )}
        <ActionMenu
          actions={actions}
          label={t("recordGraph.menu", { label: node.label })}
          className="-mr-1.5 shrink-0"
        />
      </div>
      <Marks node={node} />
      <Handle type="source" position={Position.Bottom} style={CENTRE} isConnectable={false} />
    </div>
  )
}

/** One plain value of the focused node: "field name: value", small and muted. */
export function LeafNodeView({ data }: NodeProps<LeafFlowNode>) {
  return (
    <div className="h-full w-full overflow-hidden rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
      <Handle type="target" position={Position.Top} style={CENTRE} isConnectable={false} />
      <span className="line-clamp-3 break-words">
        <span className="font-medium">{data.leaf.label}:</span> {data.leaf.value}
      </span>
    </div>
  )
}
