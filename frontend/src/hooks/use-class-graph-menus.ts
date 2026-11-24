import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import type { MenuAction } from "@/components/graph/context-menu"
import type { RefHandler } from "@/components/resources/property-value"
import { useEntryActions } from "@/hooks/use-entry-actions"
import type { useGraphEdit } from "@/hooks/use-graph-edit"
import { CLASS } from "@/hooks/use-resources"
import { useBuiltOn } from "@/hooks/use-reuse"
import type { NewItem } from "@/hooks/use-selected-item"
import type { GraphEdge, GraphNode } from "@/lib/ontology-graph"
import { labelOf, type Tree } from "@/lib/tree"

type Options = {
  project: ProjectOut
  tree: Tree
  edit: ReturnType<typeof useGraphEdit>
  blocked: string | null
  onSelect: (localId: string | null) => void
  onCreate?: (item: NewItem) => void
  onRelation: (values: Record<string, unknown>) => void
}

/** Where an edge's menu opens: the pointer. */
export type Point = { x: number; y: number }

/**
 * The menus of the class graph (WP-191, D2: no toolbar): a class has "Show details", "Focus here" and its entry actions
 * (`useEntryActions`; those that link to it wait while its form has unsaved changes or a graph change is saved); a class outside the
 * project has none. An edge has "Open relation" and "Remove…", which asks to confirm (and which end, WP-132 D3). Right-click, long
 * press and an edge click open one menu at the pointer (`menu`); "⋯" on the selected class reads `nodeActions` directly.
 */
export function useClassGraphMenus({ project, tree, edit, blocked, onSelect, onCreate, onRelation }: Options) {
  const { t } = useTranslation()
  const builtOn = useBuiltOn(project)
  const busy = (id: string) => id === blocked || edit.mutation.isPending
  const entry = useEntryActions({ project, builtOn, movable: true, onCreate, onNewProperty: onRelation, busy })
  const [menu, setMenu] = useState<{ at: Point; label: string; actions: MenuAction[] } | null>(null)
  const [removing, setRemoving] = useState<GraphEdge | null>(null)
  const [moved, setMoved] = useState<string | null>(null)
  const refs: RefHandler = { label: (id) => (tree.nodes.has(id) ? labelOf(tree, id) : null), open: onSelect }
  const nodeActions = (node: GraphNode, focus: (id: string) => void): MenuAction[] =>
    node.kind === "foreign"
      ? []
      : [
          { id: "open", label: t("graph.open"), run: () => onSelect(node.id), group: "view" },
          { id: "focus", label: t("graph.focusHere"), run: () => focus(node.id), group: "view" },
          ...entry.actionsFor({ localId: node.id, type: CLASS }),
        ]
  const edgeActions = (edge: GraphEdge): MenuAction[] => [
    ...(edge.property
      ? [{ id: "open", label: t("ontology.graph.edge.open"), run: () => onSelect(edge.property) }]
      : []),
    ...(edit.canRemove(edge)
      ? [{ id: "remove", label: t("ontology.graph.edge.remove"), run: () => setRemoving(edge), destructive: true }]
      : []),
  ]
  /** One menu at a time, at the pointer; nothing opens without actions (e.g. "is a kind of" where removing is not allowed). */
  const show = (at: Point, label: string, actions: MenuAction[]) => {
    if (actions.length) setMenu({ at, label, actions })
  }
  /** A click or right-click on an edge. */
  const openEdge = (edge: GraphEdge, at: Point) => show(at, t("ontology.graph.edge.menu"), edgeActions(edge))
  /** Right-click or a long press on a class (`focus`: the graph view's, for "Focus here"). */
  const openNode = (node: GraphNode, at: Point, focus: (id: string) => void) =>
    show(at, t("ontology.graph.menu", { label: node.label }), nodeActions(node, focus))
  return {
    entry,
    refs,
    nodeActions,
    menu,
    openEdge,
    openNode,
    closeMenu: () => setMenu(null),
    removing,
    stopRemoving: () => setRemoving(null),
    moved,
    setMoved,
  }
}
