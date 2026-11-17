import type { ResourceOut } from "@/api/app/types.gen"
import { pickLang, type LangMap } from "@/lib/lang"
import { labelOf, type Tree } from "@/lib/tree"
import { shortUri } from "@/lib/urls"
import { GraphFilter, isDeprecated, type GraphOptions } from "@/lib/ontology-graph-filter"
import { graphIdOf, targetsOf, type Target } from "@/lib/ontology-relations"

/** The graph never shows more classes than this (WP-054 D2): CRM-sized ontologies are unreadable as one picture. */
export const NODE_CAP = 150

const OBJECT_PROPERTY = "owl:ObjectProperty"
const DATATYPE_PROPERTY = "owl:DatatypeProperty"

/** A class of the project, or a domain/range target outside it (`foreign`: muted, not selectable, not expandable; `uri`: its web
 * address, null when it is only named by an unknown code). `own`: a class of the project, not taken from a built-on data model. */
export type GraphNode = {
  id: string
  label: string
  foreign: boolean
  uri: string | null
  deprecated: boolean
  own: boolean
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
/** A property that applies to every kind of thing (no "applies to"), listed beside the graph instead of drawn (WP-128). */
export type GeneralProperty = { id: string; label: string }

type Relation = {
  property: string
  label: string
  source: string
  target: string
  askEnd: boolean
  reverse: string | null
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
 * `options` (WP-128) leave out what is no longer in use and the classes of the data models the ontology builds on.
 */
export class OntologyGraphBuilder {
  private readonly relations = new Map<string, Relation[]>()
  private readonly attributes = new Map<string, string[]>()
  private readonly foreignLabels = new Map<string, string>()
  private readonly foreignUris = new Map<string, string>()

  /** The properties without "applies to", by label. */
  readonly general: GeneralProperty[]

  /** `full`: the whole class tree (labels, codes); `tree`: the hierarchy the graph walks. */
  private readonly full: Tree
  private readonly tree: Tree
  private readonly filter: GraphFilter
  private readonly lang: string

  constructor(tree: Tree, properties: ResourceOut[], lang: string, options: Partial<GraphOptions> = {}) {
    this.full = tree
    this.filter = new GraphFilter(tree, options)
    this.tree = this.filter.hierarchy
    this.lang = lang
    const drawn = properties.filter((p) => this.filter.shows(p))
    const { reverse, hidden } = inversePairs(drawn)
    for (const property of drawn) {
      if (!hidden.has(property.local_id ?? "")) this.index(property, reverse.get(property.local_id ?? ""))
    }
    this.general = drawn
      .filter((p) => p.local_id && !targetsOf(p.data.domain).length)
      .map((p) => ({ id: p.local_id!, label: labelIn(p, lang) }))
      .sort((a, b) => a.label.localeCompare(b.label))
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

  /** The focus classes (in order: the start, then each expanded one; none known: the roots) with their neighbourhoods, at most `cap`
   * nodes. */
  build(focus: string[], cap = NODE_CAP): OntologyGraph {
    const shown = new Set<string>()
    let truncated = false
    const add = (id: string) => {
      if (shown.has(id) || !this.has(id)) return
      if (shown.size >= cap) truncated = true
      else shown.add(id)
    }
    const known = focus.filter((id) => this.tree.nodes.has(id))
    const start = known.length ? known : this.tree.roots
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
      label: foreign ? this.foreignLabels.get(id)! : labelOf(this.full, id),
      foreign,
      uri: foreign ? (this.foreignUris.get(id) ?? null) : null,
      deprecated: isDeprecated(this.full.nodes.get(id)?.status),
      own: !foreign && !this.filter.imported(id),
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
    const domainList = targetsOf(property.data.domain)
    const domains = this.nodeIds(domainList)
    if (property.type === DATATYPE_PROPERTY) {
      for (const domain of domains) this.attributes.set(domain, [...(this.attributes.get(domain) ?? []), label])
      return
    }
    if (property.type !== OBJECT_PROPERTY) return
    const rangeList = targetsOf(property.data.range)
    const ranges = this.nodeIds(rangeList)
    const askEnd = domainList.length > 1 && rangeList.length > 1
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

  /** `graphIdOf` of each value, remembering a foreign node's label (its local name; a muted class keeps its own) and web address.
   * Classes left out by the options are skipped. */
  private nodeIds(values: Target[]): string[] {
    return values.flatMap((value) => {
      const id = graphIdOf(this.full, value)
      if (this.filter.dropped(id)) return []
      if (this.filter.muted(id) && !this.foreignLabels.has(id)) {
        this.foreignLabels.set(id, labelOf(this.full, id))
        this.foreignUris.set(id, value.uri ?? id)
      }
      return [this.nodeId(id, value)]
    })
  }

  private nodeId(id: string, value: Target): string {
    if (this.tree.nodes.has(id) || this.foreignLabels.has(id)) return id
    this.foreignLabels.set(id, value.uri ? shortUri(value.uri) : (value.ref ?? ""))
    if (value.uri) this.foreignUris.set(id, value.uri)
    return id
  }
}
