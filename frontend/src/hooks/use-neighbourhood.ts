import { useMemo, useState } from "react"
import { useQuery, type QueryClient } from "@tanstack/react-query"
import { entryGraphOptions } from "@/api/app/@tanstack/react-query.gen"
import type { FocusControls } from "@/components/graph/focus-bar"
import type { Depth } from "@/hooks/use-graph-focus"
import { entryKey, toEntryGraph, type EntryNode, type Target } from "@/lib/entry-graph"

/** The graph around one entry (WP-042), `depth` rings; nothing without a target. */
export function useNeighbourhood(target: Target | null, depth: Depth) {
  return useQuery({
    ...entryGraphOptions({ path: { slug: target?.slug ?? "" }, query: { id: target?.localId ?? "", depth } }),
    enabled: Boolean(target),
  })
}

/** After a record was saved: every fetched graph may hold it (a term's graph shows the records using it), so all are refetched. */
export function invalidateGraphs(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => (query.queryKey[0] as { _id?: string } | undefined)?._id === "entryGraph",
  })
}

const keyOf = (target: Target) => entryKey(target.slug, target.localId)

/** A node that can be focused: an entry the viewer can read (addresses are never expanded). */
export function targetOf(node: EntryNode | undefined): Target | null {
  return node?.slug && node.localId ? { slug: node.slug, localId: node.localId, label: node.label } : null
}

/** The trail after focusing `target`: back to it when it is an earlier focus, else one step further. */
function focused(trail: Target[], target: Target): Target[] {
  const index = trail.findIndex((t) => keyOf(t) === keyOf(target))
  return index >= 0 ? trail.slice(0, index + 1) : [...trail, target]
}

/**
 * The documentation graph's focus (WP-231): each focus fetches its own neighbourhood from the server (keyed by project, id and
 * depth), seen from the documentation project `home`; the trail leads back through earlier focuses. Starts on `start` (D1) until
 * the person moves the focus; local state, never stored. `unnamed`: the label of an address.
 */
export function useEntryGraphFocus(home: string, start: Target | null, unnamed: string) {
  const [moved, setMoved] = useState<Target[]>([])
  const [depth, setDepth] = useState<Depth>(1)
  const trail = moved.length ? moved : start ? [start] : []
  const current = trail.at(-1) ?? null
  const query = useNeighbourhood(current, depth)
  const queried = current?.slug
  const graph = useMemo(
    () => (query.data && queried ? toEntryGraph(query.data, queried, home, unnamed) : undefined),
    [query.data, queried, home, unnamed]
  )
  const go = (target: Target) => setMoved(focused(trail, target))
  const focus = (id: string) => {
    const target = trail.find((t) => keyOf(t) === id) ?? targetOf(graph?.nodes.find((n) => n.id === id))
    if (target) go(target)
  }
  const controls: FocusControls = {
    current: current && keyOf(current),
    trail: trail.map((t) => ({ id: keyOf(t), label: t.label })),
    depth,
    setDepth,
    focus,
  }
  return { graph, query, current, controls, go, key: `${controls.current ?? ""}:${depth}` }
}
