import type { PropertyCandidateOut } from "@/api/app/types.gen"
import type { LangMap } from "@/lib/lang"

/**
 * The properties a field may record, grouped for the add dialogs (WP-136, ADR-0029 § 3): the form's data model first, then every
 * property of the built-on releases in one collapsed group ("More properties", WP-209), then the reverse relations (inverse steps).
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
  const own = forward.filter((c) => c.source.own)
  const more = forward.filter((c) => !c.source.own)
  return [
    ...(own.length ? [{ id: "own", kind: "own" as const, title: own[0].source.title, items: own }] : []),
    ...(more.length ? [{ id: "more", kind: "built-on" as const, title: {}, items: more }] : []),
    ...(reverse.length ? [{ id: "reverse", kind: "reverse" as const, title: {}, items: reverse }] : []),
  ]
}
