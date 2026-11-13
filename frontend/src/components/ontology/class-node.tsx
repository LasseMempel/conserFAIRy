import { Handle, Position, type Node, type NodeProps } from "@xyflow/react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import type { GraphNode } from "@/lib/ontology-graph"
import { cn } from "@/lib/utils"

const MAX_ATTRIBUTES = 5

export type ClassNodeData = { node: GraphNode; selected: boolean; onOpen: (id: string) => void; onExpand: (id: string) => void }
export type ClassFlowNode = Node<ClassNodeData, "class">

/** One class in the graph: its label (opens the detail panel), its datatype properties, "show more" while it has hidden neighbours.
 * Classes outside the project are muted and only show their local name. */
export function ClassNode({ data: { node, selected, onOpen, onExpand } }: NodeProps<ClassFlowNode>) {
  const { t } = useTranslation()
  const shown = node.attributes.length > MAX_ATTRIBUTES ? node.attributes.slice(0, MAX_ATTRIBUTES - 1) : node.attributes
  return (
    <div className={cn("flex h-full flex-col rounded-md border bg-card px-2 py-1.5 text-sm text-card-foreground shadow-xs",
      node.foreign && "border-dashed bg-muted text-muted-foreground shadow-none", selected && "ring-2 ring-ring")}>
      <Handle type="target" position={Position.Bottom} isConnectable={false} className="opacity-0" />
      <div className="flex items-center gap-1">
        {node.foreign
          ? <span className="min-w-0 flex-1 truncate italic" title={node.label}>{node.label}</span>
          : (
            <button type="button" className={cn("min-w-0 flex-1 truncate text-left font-medium underline-offset-2 hover:underline",
              node.deprecated && "line-through")} title={node.label} onClick={() => onOpen(node.id)}>
              {node.label}
            </button>
          )}
        {node.expandable && (
          <Button type="button" size="icon-xs" variant="ghost" className="nodrag" aria-label={t("ontology.graph.showMore", { label: node.label })}
            title={t("ontology.graph.showMore", { label: node.label })} onClick={() => onExpand(node.id)}>
            <Plus />
          </Button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="mt-1 grid gap-0 text-xs text-muted-foreground">
          {shown.map((label, i) => <li key={i} className="truncate leading-5">{label}</li>)}
          {shown.length < node.attributes.length && (
            <li className="leading-5">{t("ontology.graph.moreValues", { count: node.attributes.length - shown.length })}</li>
          )}
        </ul>
      )}
      <Handle type="source" position={Position.Top} isConnectable={false} className="opacity-0" />
    </div>
  )
}
