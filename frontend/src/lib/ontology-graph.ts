import dagre from "@dagrejs/dagre"
import type { ResourceOut } from "@/api/app/types.gen"
import { pickLang, type LangMap } from "@/lib/lang"
import { labelOf, type Tree } from "@/lib/tree"
import { shortUri } from "@/lib/urls"

/** The graph never shows more classes than this (WP-054 D2): CRM-sized ontologies are unreadable as one picture. */
export const NODE_CAP = 150

const OBJECT_PROPERTY = "owl:ObjectProperty"
const DATATYPE_PROPERTY = "owl:DatatypeProperty"
const FOREIGN = "foreign:"

/** A class of the project, or a domain/range target outside it (`foreign`: muted, not selectable, not expandable; `uri`: its web
 * address, null when it is only named by an unknown code). */
export type GraphNode = {
  id: string
  label: string
  foreign: boolean
  uri: string | null
  deprecated: boolean
  attributes: string[]
  expandable: boolean
}
/** `kindOf`: "is a kind of" from child to parent; `relation`: an object property (`property`: its code) from a class of its domain to
 * one of its range, labelled with the property. `askEnd`: domain and range both list several classes, so removing the edge asks which
 * end to drop (WP-132 D3). `reverse`: label of the inverse property on the same edge, which follows a change (WP-150). */
export type GraphEdge = {
  id: string
  source: string
  target: string
  kind: "kindOf" | "relation"
  label: string | null
  property: string | null
  askEnd: boolean
  reverse: string | null
}
export type OntologyGraph = { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean }

export type LayoutBox = { x: number; y: number; width: number; height: number }

type Relation = {
  property: string
  label: string
  source: string
  target: string
  askEnd: boolean
  reverse: string | null
}

/** Local ids or URIs referenced by a `domain`/`range` list (`{ref}` or `{uri}` entries, union meaning: ADR-0029 § 5). */
export type Target = { ref?: string; uri?: string }

function targetsOf(value: unknown): Target[] {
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

function labelIn(property: ResourceOut, lang: string): string {
  return pickLang(property.data.label as LangMap | undefined, lang)?.text ?? property.local_id ?? ""
}

/** Inverse pairs of object properties (WP-133 D2): one edge each, in the direction of the property that does not carry `inverseOf`
 * (both carry it, as in CRM: the one whose code sorts first). `reverse`: forward id → the other property; `hidden`: the others. */
export function inversePairs(properties: ResourceOut[]): { reverse: Map<string, ResourceOut>; hidden: Set<string> } {
  const objects = properties.filter((p) => p.type === OBJECT_PROPERTY && p.local_id)
  const byId = new Map(objects.map((p) => [p.local_id!, p]))
  const reverse = new Map<string, ResourceOut>()
  const hidden = new Set<string>()
  const byCode = (a: ResourceOut, b: ResourceOut) => a.local_id!.localeCompare(b.local_id!)
  const paired = (p: ResourceOut) => reverse.has(p.local_id!) || hidden.has(p.local_id!)
  for (const property of [...objects].sort(byCode)) {
    const [named] = targetsOf([property.data.inverseOf])
    const other = named && byId.get(named.ref ?? named.uri ?? "")
    if (!other || other === property || paired(property) || paired(other)) continue
    const forward = other.data.inverseOf ? [property, other].sort(byCode)[0] : other
    reverse.set(forward.local_id!, forward === other ? property : other)
    hidden.add((forward === other ? property : other).local_id!)
  }
  return { reverse, hidden }
}

/**
 * Classes (the class tree) and properties as a graph around chosen classes: their parents, children and the relations where they are
 * domain or range, with the other ends. Pure: no React, no requests; the caller passes the cached tree and property lists.
 */
export class OntologyGraphBuilder {
  private readonly relations = new Map<string, Relation[]>()
  private readonly attributes = new Map<string, string[]>()
  private readonly foreignLabels = new Map<string, string>()
  private readonly foreignUris = new Map<string, string>()

  private readonly tree: Tree
  private readonly lang: string

  constructor(tree: Tree, properties: ResourceOut[], lang: string) {
    this.tree = tree
    this.lang = lang
    const { reverse, hidden } = inversePairs(properties)
    for (const property of properties) {
      if (!hidden.has(property.local_id ?? "")) this.index(property, reverse.get(property.local_id ?? ""))
    }
  }

  /** A class of the project or a known foreign node. */
  has(id: string): boolean {
    return this.tree.nodes.has(id) || this.foreignLabels.has(id)
  }

  /** The classes next to `id`: parents, children and the other ends of its relations (foreign classes have none). */
  neighbours(id: string): string[] {
    if (!this.tree.nodes.has(id)) return []
    const ends = (this.relations.get(id) ?? []).map((r) => (r.source === id ? r.target : r.source))
    return [...new Set([...(this.tree.parents.get(id) ?? []), ...(this.tree.children.get(id) ?? []), ...ends])].filter(
      (n) => n !== id
    )
  }

  /** The focus classes (in order: the start, then each expanded one) with their neighbourhoods, at most `cap` nodes. */
  build(focus: string[], cap = NODE_CAP): OntologyGraph {
    const shown = new Set<string>()
    let truncated = false
    const add = (id: string) => {
      if (shown.has(id) || !this.has(id)) return
      if (shown.size >= cap) truncated = true
      else shown.add(id)
    }
    const start = focus.filter((id) => this.tree.nodes.has(id))
    for (const id of start) add(id)
    for (const id of start) this.neighbours(id).forEach(add)
    const expanded = new Set(start)
    const nodes = [...shown].map((id) => this.node(id, expanded, shown))
    return { nodes, edges: this.edges(shown), truncated }
  }

  private node(id: string, expanded: Set<string>, shown: Set<string>): GraphNode {
    const foreign = !this.tree.nodes.has(id)
    return {
      id,
      label: foreign ? this.foreignLabels.get(id)! : labelOf(this.tree, id),
      foreign,
      uri: foreign ? (this.foreignUris.get(id) ?? null) : null,
      deprecated: this.tree.nodes.get(id)?.status === "deprecated",
      attributes: this.attributes.get(id) ?? [],
      expandable: !foreign && !expanded.has(id) && this.neighbours(id).some((n) => !shown.has(n)),
    }
  }

  private edges(shown: Set<string>): GraphEdge[] {
    const edges: GraphEdge[] = []
    for (const child of shown) {
      for (const parent of this.tree.parents.get(child) ?? []) {
        if (!shown.has(parent)) continue
        edges.push({
          id: `kindOf:${child}>${parent}`,
          source: child,
          target: parent,
          kind: "kindOf",
          label: null,
          property: null,
          askEnd: false,
          reverse: null,
        })
      }
    }
    const seen = new Set<string>()
    for (const id of shown) {
      for (const r of this.relations.get(id) ?? []) {
        const edgeId = `relation:${r.property}:${r.source}>${r.target}`
        if (seen.has(edgeId) || !shown.has(r.source) || !shown.has(r.target)) continue
        seen.add(edgeId)
        edges.push({
          id: edgeId,
          source: r.source,
          target: r.target,
          kind: "relation",
          label: r.label,
          property: r.property,
          askEnd: r.askEnd,
          reverse: r.reverse,
        })
      }
    }
    return edges
  }

  /** `reverse`: the inverse property drawn on the same edge ("forward / reverse"). */
  private index(property: ResourceOut, reverse?: ResourceOut) {
    const id = property.local_id ?? ""
    const label = reverse
      ? `${labelIn(property, this.lang)} / ${labelIn(reverse, this.lang)}`
      : labelIn(property, this.lang)
    const domains = targetsOf(property.data.domain).map((t) => this.nodeId(t))
    if (property.type === DATATYPE_PROPERTY) {
      for (const domain of domains) this.attributes.set(domain, [...(this.attributes.get(domain) ?? []), label])
      return
    }
    if (property.type !== OBJECT_PROPERTY) return
    const ranges = targetsOf(property.data.range).map((t) => this.nodeId(t))
    const askEnd = domains.length > 1 && ranges.length > 1
    for (const source of domains) {
      for (const target of ranges) {
        const relation = {
          property: id,
          label,
          source,
          target,
          askEnd,
          reverse: reverse ? labelIn(reverse, this.lang) : null,
        }
        this.relations.set(source, [...(this.relations.get(source) ?? []), relation])
        if (target !== source) this.relations.set(target, [...(this.relations.get(target) ?? []), relation])
      }
    }
  }

  /** `graphIdOf`, remembering a foreign node's label (its local name) and web address. */
  private nodeId(value: Target): string {
    const id = graphIdOf(this.tree, value)
    if (this.tree.nodes.has(id) || this.foreignLabels.has(id)) return id
    this.foreignLabels.set(id, value.uri ? shortUri(value.uri) : (value.ref ?? ""))
    if (value.uri) this.foreignUris.set(id, value.uri)
    return id
  }
}

const NODE_WIDTH = 220
const LINE = 20
/** Padding, border and the "show more" button around the label (`class-node.tsx`). */
const FRAME = 22
/** About as many characters as fit on one label line of a node (text-sm, minus padding and the "show more" button). */
const CHARS_PER_LINE = 18
/** The label wraps to at most this many lines, then it is cut (`line-clamp-2` in `class-node.tsx`). */
export const LABEL_LINES = 2

/** Label lines of a node, estimated by wrapping at spaces (a word longer than a line breaks): 1 or `LABEL_LINES`. */
export function labelLines(label: string): number {
  let lines = 1
  let used = 0
  for (const { length } of label.split(/\s+/).filter(Boolean)) {
    if (used && used + 1 + length <= CHARS_PER_LINE) {
      used += 1 + length
      continue
    }
    if (used) lines += 1
    lines += Math.ceil(length / CHARS_PER_LINE) - 1
    used = length % CHARS_PER_LINE || CHARS_PER_LINE
  }
  return Math.min(lines, LABEL_LINES)
}

/** Node height: the label lines plus one line per attribute (at most four, then "+n"). */
export function nodeHeight(node: GraphNode): number {
  const attributes = Math.min(node.attributes.length, 5)
  return FRAME + labelLines(node.label) * LINE + (attributes ? 4 + attributes * LINE : 0)
}

/** Positions by dagre (parents above their children); nothing is stored, a dragged node stays moved for the session only. */
export function layoutGraph(graph: OntologyGraph): Map<string, LayoutBox> {
  const g = new dagre.graphlib.Graph({ multigraph: true })
  g.setGraph({ rankdir: "BT", nodesep: 48, ranksep: 96 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const node of graph.nodes) g.setNode(node.id, { width: NODE_WIDTH, height: nodeHeight(node) })
  for (const edge of graph.edges) g.setEdge(edge.source, edge.target, {}, edge.id)
  dagre.layout(g)
  const positions = new Map<string, LayoutBox>()
  for (const node of graph.nodes) {
    const { x, y, width, height } = g.node(node.id)
    positions.set(node.id, { x: x - width / 2, y: y - height / 2, width, height })
  }
  return positions
}
