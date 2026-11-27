import { useMemo, useState } from "react"
import { useQuery, type QueryClient } from "@tanstack/react-query"
import { entryGraphOptions } from "@/api/app/@tanstack/react-query.gen"
import type { FocusControls } from "@/components/graph/focus-bar"
import type { Depth } from "@/hooks/use-graph-focus"
import type { GraphOut } from "@/api/app/types.gen"
import { entryKey, toEntryGraph, type EntryNode, type Target } from "@/lib/entry-graph"

/** What a graph query asks for: the rings around one entry, or a whole project (no entry, WP-234 D2). */
export type GraphAsk = { target: Target; depth: Depth } | { whole: string }

/** The graph around one entry (WP-042) or of a whole project; nothing without an ask. */
export function useNeighbourhood(ask: GraphAsk | null) {
  const options =
    ask && "target" in ask
      ? { path: { slug: ask.target.slug }, query: { id: ask.target.localId, depth: ask.depth } }
      : { path: { slug: ask?.whole ?? "" } }
  return useQuery({ ...entryGraphOptions(options), enabled: Boolean(ask) })
}

/** After a record was saved: every fetched graph may hold it (a term's graph shows the records using it), so all are refetched. */
export function invalidateGraphs(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => (query.queryKey[0] as { _id?: string } | undefined)?._id === "entryGraph",
  })
}

const keyOf = (target: Target) => entryKey(target.slug, target.localId)
const crumb = (target: Target) => ({ id: keyOf(target), label: target.label })

/** A node that can be focused: an entry the viewer can read (addresses are never expanded). */
export function targetOf(node: EntryNode | undefined): Target | null {
  return node?.slug && node.localId ? { slug: node.slug, localId: node.localId, label: node.label } : null
}

/** The trail after focusing `target`: back to it when it is an earlier focus, else one step further. */
function focused(trail: Target[], target: Target): Target[] {
  const index = trail.findIndex((t) => keyOf(t) === keyOf(target))
  return index >= 0 ? trail.slice(0, index + 1) : [...trail, target]
}

/** The start of a project too large to show at once (WP-234 D5, D6): the entry the server picked; null otherwise. */
function fallbackOf(out: GraphOut | undefined, home: string, unnamed: string): Target | null {
  if (!out?.too_large || !out.start) return null
  return { slug: home, localId: out.start, label: out.nodes.find((n) => n.id === out.start)?.name ?? unnamed }
}

/** `start`: the whole project is asked first; `whole`: chosen by the person; `fallback`: the start of a too-large project. */
type Mode = "start" | "whole" | "fallback" | "focus"

/**
 * The documentation graph's focus (WP-231, WP-234): first the whole project `home` (no focus, no trail); when the server says it is
 * too large, its most connected record with 2 steps and a note (D5). Each focus fetches its own neighbourhood (keyed by project, id
 * and depth), seen from `home`; the trail leads back through earlier focuses; "whole project" leaves the focus. Local state, never
 * stored. `unnamed`: the label of an address.
 */
export function useEntryGraphFocus(home: string, unnamed: string) {
  const [mode, setMode] = useState<Mode>("start")
  const [moved, setMoved] = useState<Target[]>([])
  const [depth, setDepth] = useState<Depth>(1)
  const whole = mode === "start" || mode === "whole"
  const trail = whole ? [] : moved
  const current = trail.at(-1) ?? null
  const query = useNeighbourhood(whole ? { whole: home } : current && { target: current, depth })
  const fallback = mode === "start" ? fallbackOf(query.data, home, unnamed) : null
  if (fallback) {
    setMode("fallback")
    setMoved([fallback])
    setDepth(2)
  }
  const queried = whole ? home : current?.slug
  const graph = useMemo(
    () =>
      query.data && !query.data.too_large && queried ? toEntryGraph(query.data, queried, home, unnamed) : undefined,
    [query.data, queried, home, unnamed]
  )
  const go = (target: Target) => {
    setMode("focus")
    setMoved(focused(trail, target))
  }
  const focus = (id: string) => {
    const target = trail.find((t) => keyOf(t) === id) ?? targetOf(graph?.nodes.find((n) => n.id === id))
    if (target) go(target)
  }
  const showAll = () => setMode("whole")
  const controls: FocusControls = {
    current: current && keyOf(current),
    trail: trail.map(crumb),
    depth,
    setDepth,
    focus,
    showAll,
  }
  const tooLarge = mode === "fallback" || (mode === "whole" && Boolean(query.data?.too_large))
  return { graph, query, current, controls, go, tooLarge, key: `${mode}:${controls.current ?? ""}:${depth}` }
}
