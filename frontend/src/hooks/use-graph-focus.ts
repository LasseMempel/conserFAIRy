import { useMemo, useState } from "react"
import { focusOn, showAll, type FocusEdge, type FocusGraph, type FocusNode } from "@/lib/graph-focus"

/** How many steps around the focus are shown; `ALL_STEPS` walks until nothing new appears (the server's `MAX_DEPTH`, WP-234 D1). */
export type Depth = number
export const ALL_STEPS = 50

/** The trail after focusing `id`: back to it when it is an earlier focus, else one step further. */
function focused(trail: string[], id: string): string[] {
  const index = trail.indexOf(id)
  return index >= 0 ? trail.slice(0, index + 1) : [...trail, id]
}

/**
 * Which part of a graph is shown (WP-178): the focused node with its neighbourhood (`depth` steps over the edges `follows` accepts),
 * else the whole graph; at most `cap` nodes. `trail`: the focuses so far, the last one current; focusing an earlier one goes back to
 * it. Starts focused on `start` when it is in the graph; each new `request` (a choice in the table beside the graph, WP-129) focuses
 * its node. Local state, never stored (D3): a reload starts again from the selection. `follows` must be stable (a module-level
 * function), as it keys the cut.
 */
export function useGraphFocus<N extends FocusNode, E extends FocusEdge>(
  graph: FocusGraph<N, E>,
  follows: (edge: E) => boolean,
  cap: number,
  start: string | null,
  request: { id: string } | null = null
) {
  const has = (id: string) => graph.nodes.some((n) => n.id === id)
  const [trail, setTrail] = useState<string[]>(() => (start && has(start) ? [start] : []))
  const [handled, setHandled] = useState(request)
  if (request !== handled) {
    setHandled(request)
    if (request && has(request.id)) setTrail(focused(trail, request.id))
  }
  const [depth, setDepth] = useState<Depth>(1)
  // A focus that the switches have hidden since is skipped, so the view never goes empty.
  const { known, current, shown } = useMemo(() => {
    const known = trail.flatMap((id) => graph.nodes.find((n) => n.id === id) ?? [])
    const current = known.at(-1)?.id ?? null
    const shown = current ? focusOn(graph, current, depth, cap, follows) : showAll(graph, cap)
    return { known, current, shown }
  }, [graph, trail, depth, cap, follows])
  const focus = (id: string) => setTrail((list) => focused(list, id))
  return {
    shown,
    current,
    trail: known,
    depth,
    setDepth,
    focus,
    showAll: () => setTrail([]),
    /** Changes with every focus and depth: the canvas remounts on it, so it fits the new part and forgets dragged places. */
    key: `${current ?? ""}:${depth}`,
  }
}

export type GraphFocus = ReturnType<typeof useGraphFocus>
