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

/** What a class of the graph is (WP-193 D2), each drawn differently and named in the legend: `own` a class of the project; `term` an
 * own term class (ADR-0029 § 4, recognised inside the project); `builtOn` a class taken from a data model the ontology builds on;
 * `foreign` a domain/range target outside the project (read-only, not opened). */
export type GraphNodeKind = "own" | "term" | "builtOn" | "foreign"

/** A class of the project, or a domain/range target outside it (`uri`: its web address, null when it is only named by an unknown code). */
export type GraphNode = {
  id: string
  label: string
  kind: GraphNodeKind
  uri: string | null
  deprecated: boolean
  attributes: string[]
}

/** A class the user may change (own or own term class): it carries "+ value" and starts connections. */
export const isOwn = (node: Pick<GraphNode, "kind">) => node.kind === "own" || node.kind === "term"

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
export type OntologyGraph = { nodes: GraphNode[]; edges: GraphEdge[] }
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
 * Classes (the class tree) and properties as one graph: "is a kind of" between classes, relations from a class of a property's domain
 * to one of its range, datatype properties as values on their classes. Pure: no React, no requests; the caller passes the cached tree and property lists.
 * `options` (WP-128) leave out what is no longer in use and the classes of the data models the ontology builds on; `terms`: the term
 * classes of the project (`termClassesOf`).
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
  private readonly terms: ReadonlySet<string>

  constructor(
    tree: Tree,
    properties: ResourceOut[],
    lang: string,
    options: Partial<GraphOptions> = {},
    terms: ReadonlySet<string> = new Set()
  ) {
    this.full = tree
    this.terms = terms
    this.filter = new GraphFilter(tree, options, properties)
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

  /** Every class the options leave in (parents before their children, then the classes outside the project) with all edges; the
   * caller cuts what is shown (`lib/graph-focus.ts`). */
  build(): OntologyGraph {
    const ids = [...this.ordered(), ...this.foreignLabels.keys()]
    return { nodes: ids.map((id) => this.node(id)), edges: this.edges(new Set(ids)) }
  }

  /** The classes of the hierarchy level by level from the roots, so a capped graph keeps the top of the tree. */
  private ordered(): string[] {
    const seen = new Set<string>()
    let level = this.tree.roots
    while (level.length) {
      level.forEach((id) => seen.add(id))
      level = [...new Set(level.flatMap((id) => this.tree.children.get(id) ?? []))].filter((id) => !seen.has(id))
    }
    return [...seen, ...[...this.tree.nodes.keys()].filter((id) => !seen.has(id))]
  }

  private node(id: string): GraphNode {
    const foreign = !this.tree.nodes.has(id)
    return {
      id,
      label: foreign ? this.foreignLabels.get(id)! : labelOf(this.full, id),
      kind: this.kindOf(id),
      uri: foreign ? (this.foreignUris.get(id) ?? null) : null,
      deprecated: isDeprecated(this.full.nodes.get(id)?.status),
      attributes: this.attributes.get(id) ?? [],
    }
  }

  private kindOf(id: string): GraphNodeKind {
    if (!this.tree.nodes.has(id)) return "foreign"
    if (this.filter.imported(id)) return "builtOn"
    return this.terms.has(id) ? "term" : "own"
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

  /** `graphIdOf` of each value (a foreign node remembers its local name and web address); classes left out by the options are skipped.
   * A class the model uses is never hidden (`GraphFilter.hidden`), so every other end is in the hierarchy. */
  private nodeIds(values: Target[]): string[] {
    return values.flatMap((value) => {
      const id = graphIdOf(this.full, value)
      return this.filter.dropped(id) ? [] : [this.nodeId(id, value)]
    })
  }

  private nodeId(id: string, value: Target): string {
    if (this.tree.nodes.has(id) || this.foreignLabels.has(id)) return id
    this.foreignLabels.set(id, value.uri ? shortUri(value.uri) : (value.ref ?? ""))
    if (value.uri) this.foreignUris.set(id, value.uri)
    return id
  }
}
