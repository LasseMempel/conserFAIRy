import { Fragment, type ReactNode } from "react"
import { FocusBar } from "@/components/graph/focus-bar"
import { GraphSearch } from "@/components/graph/graph-search"
import { useGraphFocus } from "@/hooks/use-graph-focus"
import type { FocusEdge, FocusGraph, FocusNode, ShownGraph } from "@/lib/graph-focus"

type Props<N extends FocusNode, E extends FocusEdge> = {
  /** The whole graph; the view cuts the part around the focus. */
  graph: FocusGraph<N, E>
  /** The edges a focus follows (stable, a module-level function). */
  follows: (edge: E) => boolean
  cap: number
  /** The selected node: the first focus (WP-178 D3). */
  selected: string | null
  /** Focuses its node once per new request (a choice outside the graph). */
  request?: { id: string } | null
  onSelect: (id: string) => void
  /** The nodes the search finds and may select. */
  searchable: (node: N) => boolean
  /** Shown while the cap leaves nodes out. */
  truncated: ReactNode
  /** Draws the shown part (`components/graph/graph-canvas.tsx`); remounted on every focus and depth change. `focus` moves the focus
   * to a node (a "Focus here" in the caller's node menus, WP-191). */
  children: (shown: ShownGraph<N, E>, focus: (id: string) => void) => ReactNode
}

/**
 * A graph with focus and search (WP-178), knowing nothing of what its nodes are: the focused node and its neighbourhood (one or two
 * steps), a breadcrumb back through earlier focuses, "show all" to leave the focus; a search hit is focused and selected.
 */
export function GraphView<N extends FocusNode, E extends FocusEdge>(props: Props<N, E>) {
  const { graph, follows, cap, selected, request = null, onSelect, searchable, truncated, children } = props
  const focus = useGraphFocus(graph, follows, cap, selected, request)
  const jump = (id: string) => {
    focus.focus(id)
    onSelect(id)
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FocusBar focus={focus} />
        <div className="ml-auto">
          <GraphSearch nodes={graph.nodes.filter(searchable)} onPick={jump} />
        </div>
      </div>
      {focus.shown.truncated && (
        <p className="text-sm text-muted-foreground" role="status">
          {truncated}
        </p>
      )}
      <Fragment key={focus.key}>{children(focus.shown, focus.focus)}</Fragment>
    </div>
  )
}
