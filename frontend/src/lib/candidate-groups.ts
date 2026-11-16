import type { PropertyCandidateOut } from "@/api/app/types.gen"
import type { LangMap } from "@/lib/lang"

/**
 * The properties a field may record, grouped for the add dialogs (WP-136, ADR-0029 § 3): the form's data model first, then one
 * collapsed group per built-on release ("More from …"), then the reverse relations (inverse steps).
 */
export type CandidateGroup = {
  id: string
  kind: "own" | "built-on" | "reverse"
  title: LangMap
  items: PropertyCandidateOut[]
}

/** Stable key of a candidate: a property can be offered both ways (its class in domain and range). */
export function candidateKey(c: PropertyCandidateOut): string {
  return `${c.reverse ? "^" : ""}${c.uri}`
}

/** Ticked by default when a class form is new: the properties its own data model states for the class itself. */
export function preselected(c: PropertyCandidateOut): boolean {
  return c.source.own && !c.inherited && !c.reverse
}

export function groupCandidates(forward: PropertyCandidateOut[], reverse: PropertyCandidateOut[]): CandidateGroup[] {
  const groups = new Map<string, CandidateGroup>()
  for (const c of forward) {
    const id = c.source.own ? "own" : `${c.source.project}@${c.source.version}`
    if (!groups.has(id))
      groups.set(id, { id, kind: c.source.own ? "own" : "built-on", title: c.source.title, items: [] })
    groups.get(id)!.items.push(c)
  }
  const own = groups.get("own")
  const rest = [...groups.values()].filter((g) => g !== own)
  const back: CandidateGroup[] = reverse.length ? [{ id: "reverse", kind: "reverse", title: {}, items: reverse }] : []
  return [...(own ? [own] : []), ...rest, ...back]
}
