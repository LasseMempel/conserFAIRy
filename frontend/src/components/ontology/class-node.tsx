import { Handle, Position, useStore, type Node, type NodeProps } from "@xyflow/react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import type { GraphNode } from "@/lib/ontology-graph"
import { cn } from "@/lib/utils"

const MAX_ATTRIBUTES = 5
/** Wraps at word boundaries (long words break, hyphenated where the language allows) and cuts after two lines (`LABEL_LINES`). */
const LABEL = "line-clamp-2 min-w-0 flex-1 leading-5 break-words hyphens-auto"

/** `start`: a connection may be drawn from this class; `end`: one may end on it (WP-118). `value`: it carries "+ value" (WP-128), usable
 * when `start` is (not while its edit form has unsaved changes). */
export type ClassNodeData = {
  node: GraphNode
  selected: boolean
  start: boolean
  end: boolean
  value: boolean
  onOpen: (id: string) => void
  onExpand: (id: string) => void
  onValue: (id: string) => void
}
export type ClassFlowNode = Node<ClassNodeData, "class">

/** While a connection is drawn, the incoming handle covers the whole class, so dropping anywhere on it ends the connection. */
const COVER = { top: 0, left: 0, width: "100%", height: "100%", transform: "none", borderRadius: 0 }

/** One class in the graph (WP-127 D1: a rounded rectangle): its label on up to two lines (opens the detail panel), its datatype
 * properties, "show more" while it has hidden neighbours. Classes outside the project are muted, dashed and only show their local
 * name; deprecated ones are struck through. Own classes have "+ value" for editors. The height comes from `nodeHeight`, which counts
 * the same two label lines and the "+ value" line. */
export function ClassNode({ data }: NodeProps<ClassFlowNode>) {
  const { node, selected, start, end, onOpen, onExpand } = data
  const { t } = useTranslation()
  const connecting = useStore((state) => state.connection.inProgress || state.connectionClickStartHandle !== null)
  const shown = node.attributes.length > MAX_ATTRIBUTES ? node.attributes.slice(0, MAX_ATTRIBUTES - 1) : node.attributes
  return (
    <div
      data-testid="class-node"
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-2xl border bg-card px-3 py-2 text-sm",
        "text-card-foreground shadow-sm",
        node.foreign && "border-dashed bg-muted text-muted-foreground shadow-none",
        node.deprecated && "border-dashed",
        selected && "ring-2 ring-ring"
      )}
    >
      <Handle
        type="target"
        position={Position.Bottom}
        isConnectable={end}
        isConnectableStart={false}
        isConnectableEnd={end}
        className="opacity-0"
        style={connecting && end ? COVER : undefined}
      />
      <div className="flex items-start gap-1">
        {node.foreign ? (
          <span className={cn(LABEL, "italic")} title={node.label}>
            {node.label}
          </span>
        ) : (
          <button
            type="button"
            className={cn(
              LABEL,
              "text-left font-medium underline-offset-2 hover:underline",
              node.deprecated && "line-through"
            )}
            title={node.label}
            onClick={() => onOpen(node.id)}
          >
            {node.label}
          </button>
        )}
        {node.expandable && (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            className="nodrag"
            aria-label={t("ontology.graph.showMore", { label: node.label })}
            title={t("ontology.graph.showMore", { label: node.label })}
            onClick={() => onExpand(node.id)}
          >
            <Plus />
          </Button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="mt-1 grid gap-0 text-xs text-muted-foreground">
          {shown.map((label, i) => (
            <li key={i} className="truncate leading-5">
              {label}
            </li>
          ))}
          {shown.length < node.attributes.length && (
            <li className="leading-5">
              {t("ontology.graph.moreValues", { count: node.attributes.length - shown.length })}
            </li>
          )}
        </ul>
      )}
      {data.value && (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          className="nodrag mt-1 self-start"
          disabled={!start}
          aria-label={t("ontology.graph.addValue", { label: node.label })}
          title={t("ontology.graph.addValue", { label: node.label })}
          onClick={() => data.onValue(node.id)}
        >
          <Plus />
          {t("ontology.graph.value")}
        </Button>
      )}
      <Handle
        type="source"
        position={Position.Top}
        isConnectable={start}
        isConnectableStart={start}
        isConnectableEnd={false}
        className={start ? "cfy-connect" : "opacity-0"}
        title={start ? t("ontology.graph.connectFrom", { label: node.label }) : undefined}
        aria-label={start ? t("ontology.graph.connectFrom", { label: node.label }) : undefined}
      />
    </div>
  )
}
