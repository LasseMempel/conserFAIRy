/** What focusing needs of a graph: nodes with an id and a label (for the breadcrumb and the search), edges between them. */
export type FocusNode = { id: string; label: string }
export type FocusEdge = { source: string; target: string }
export type FocusGraph<N extends FocusNode = FocusNode, E extends FocusEdge = FocusEdge> = { nodes: N[]; edges: E[] }
/** The part of a graph that is drawn; `truncated`: the cap left nodes out. */
export type ShownGraph<N extends FocusNode = FocusNode, E extends FocusEdge = FocusEdge> = FocusGraph<N, E> & {
  truncated: boolean
}

/** The nodes of `ids` in the graph's order, with every edge between two of them. */
function within<N extends FocusNode, E extends FocusEdge>(
  graph: FocusGraph<N, E>,
  ids: Set<string>,
  truncated: boolean
): ShownGraph<N, E> {
  return {
    nodes: graph.nodes.filter((n) => ids.has(n.id)),
    edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
    truncated,
  }
}

/**
 * `id` and the nodes at most `depth` steps away from it over the edges `follows` accepts (in both directions), nearest first and at
 * most `cap` nodes, with every edge among them (also those not followed). An id that is not in the graph gives an empty graph.
 */
export function focusOn<N extends FocusNode, E extends FocusEdge>(
  graph: FocusGraph<N, E>,
  id: string,
  depth: number,
  cap: number,
  follows: (edge: E) => boolean
): ShownGraph<N, E> {
  if (!graph.nodes.some((n) => n.id === id)) return { nodes: [], edges: [], truncated: false }
  const next = new Map<string, string[]>()
  const link = (from: string, to: string) => next.set(from, [...(next.get(from) ?? []), to])
  for (const edge of graph.edges.filter(follows)) {
    link(edge.source, edge.target)
    link(edge.target, edge.source)
  }
  const shown = new Set([id])
  let ring = [id]
  let truncated = false
  for (let step = 0; step < depth && !truncated; step++) {
    const outer: string[] = []
    for (const other of ring.flatMap((n) => next.get(n) ?? [])) {
      if (shown.has(other)) continue
      if (shown.size >= cap) {
        truncated = true
        break
      }
      shown.add(other)
      outer.push(other)
    }
    ring = outer
  }
  return within(graph, shown, truncated)
}

/** The whole graph, or its first `cap` nodes (in the graph's order) with the edges among them. */
export function showAll<N extends FocusNode, E extends FocusEdge>(
  graph: FocusGraph<N, E>,
  cap: number
): ShownGraph<N, E> {
  return within(graph, new Set(graph.nodes.slice(0, cap).map((n) => n.id)), graph.nodes.length > cap)
}
