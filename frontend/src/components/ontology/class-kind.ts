import { BookOpen, Tag, type LucideIcon } from "lucide-react"
import type { GraphNodeKind } from "@/lib/ontology-graph"

/** Each kind of class by colour token plus icon or border, never colour alone (WP-193 D2; named in `GraphLegend`). */
export const KIND_LOOK: Record<GraphNodeKind, string> = {
  own: "bg-card text-card-foreground shadow-sm",
  term: "bg-graph-term text-graph-term-foreground shadow-sm",
  builtOn: "bg-graph-built-on text-graph-built-on-foreground shadow-none",
  foreign: "border-dashed bg-graph-built-on text-graph-built-on-foreground shadow-none",
}
/** The icon before the label (`hasKindIcon`: the label line is that much shorter in `nodeHeight`). */
export const KIND_ICON: Partial<Record<GraphNodeKind, LucideIcon>> = { term: Tag, builtOn: BookOpen }
