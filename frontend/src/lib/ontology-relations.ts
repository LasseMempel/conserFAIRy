import type { Tree } from "@/lib/tree"

const FOREIGN = "foreign:"

/** Local ids or URIs referenced by a `domain`/`range` list (`{ref}` or `{uri}` entries, union meaning: ADR-0029 § 5). */
export type Target = { ref?: string; uri?: string }

export function targetsOf(value: unknown): Target[] {
  const items: unknown[] = Array.isArray(value) ? value : []
  return items.flatMap((item): Target[] => {
    if (!item || typeof item !== "object") return []
    const { ref, uri } = item as { ref?: unknown; uri?: unknown }
    if (typeof ref === "string" && ref) return [{ ref }]
    if (typeof uri === "string" && uri) return [{ uri }]
    return []
  })
}

/** The graph node of a `{ref}`/`{uri}` value: a class of the project by local id (also when given as its kept URI), else a foreign
 * node named after the value. */
export function graphIdOf(tree: Tree, { ref, uri }: Target): string {
  if (ref && tree.nodes.has(ref)) return ref
  const target = uri ?? ref ?? ""
  return tree.nodes.has(target) ? target : FOREIGN + target
}

/** The two lists of an object property: "applies to" (`domain`) and "value" (`range`). */
export type RelationEnd = "domain" | "range"

/** An object property's data without the edge `source → target` (WP-118, WP-132 D3). A union pair cannot drop just one pair, so one
 * end leaves its list: `end` when the user chose it; else the side that lists several classes (domain first); when both name one
 * class, both leave and the property connects nothing. An emptied list is left out. */
export function relationWithout(
  tree: Tree,
  data: Record<string, unknown>,
  source: string,
  target: string,
  end?: RelationEnd
): Record<string, unknown> {
  const { domain, range, ...rest } = data
  const several = (value: unknown) => targetsOf(value).length > 1
  const drop = end ?? (several(domain) ? "domain" : several(range) ? "range" : null)
  const keep = (name: RelationEnd, value: unknown, id: string) => {
    if (value === undefined) return {}
    if (drop !== null && drop !== name) return { [name]: value }
    const left = (Array.isArray(value) ? value : []).filter((item) =>
      targetsOf([item]).every((t) => graphIdOf(tree, t) !== id)
    )
    return left.length ? { [name]: left } : {}
  }
  return { ...rest, ...keep("domain", domain, source), ...keep("range", range, target) }
}

/** An object property's data with `source` in its domain and `target` in its range ("use an existing relation", WP-132 D3); a class
 * already listed is not added again. */
export function relationWith(
  tree: Tree,
  data: Record<string, unknown>,
  source: Target,
  target: Target
): Record<string, unknown> {
  const add = (value: unknown, item: Target) => {
    const list = Array.isArray(value) ? value : []
    const id = graphIdOf(tree, item)
    return targetsOf(list).some((t) => graphIdOf(tree, t) === id) ? list : [...list, item]
  }
  return { ...data, domain: add(data.domain, source), range: add(data.range, target) }
}
