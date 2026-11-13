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
  id: string; label: string; foreign: boolean; uri: string | null; deprecated: boolean; attributes: string[]; expandable: boolean
}
/** `kindOf`: "is a kind of" from child to parent; `relation`: an object property (`property`: its code) from domain to range, labelled
 * with the property. */
export type GraphEdge = {
  id: string; source: string; target: string; kind: "kindOf" | "relation"; label: string | null; property: string | null
}
export type OntologyGraph = { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean }

export type LayoutBox = { x: number; y: number; width: number; height: number }

type Relation = { property: string; label: string; source: string; target: string }

/** Local ids or URIs referenced by a `domain`/`range` value (`{ref}` or `{uri}`, one or a list). */
type Target = { ref?: string; uri?: string }

function targetsOf(value: unknown): Target[] {
  const items: unknown[] = Array.isArray(value) ? value : [value]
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

/** An object property's data without the edge `source → target` (WP-118): its domain and its range leave where they still name these
 * ends (both are single values, so the property then connects nothing). */
export function relationWithout(tree: Tree, data: Record<string, unknown>, source: string, target: string): Record<string, unknown> {
  const names = (value: unknown, id: string) => targetsOf(value).some((t) => graphIdOf(tree, t) === id)
  const { domain, range, ...rest } = data
  return {
    ...rest,
    ...(domain !== undefined && !names(domain, source) ? { domain } : {}),
    ...(range !== undefined && !names(range, target) ? { range } : {}),
  }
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
    for (const property of properties) this.index(property)
  }

  /** A class of the project or a known foreign node. */
  has(id: string): boolean {
    return this.tree.nodes.has(id) || this.foreignLabels.has(id)
  }

  /** The classes next to `id`: parents, children and the other ends of its relations (foreign classes have none). */
  neighbours(id: string): string[] {
    if (!this.tree.nodes.has(id)) return []
    const ends = (this.relations.get(id) ?? []).map((r) => (r.source === id ? r.target : r.source))
    return [...new Set([...(this.tree.parents.get(id) ?? []), ...(this.tree.children.get(id) ?? []), ...ends])].filter((n) => n !== id)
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
      uri: foreign ? this.foreignUris.get(id) ?? null : null,
      deprecated: this.tree.nodes.get(id)?.status === "deprecated",
      attributes: this.attributes.get(id) ?? [],
      expandable: !foreign && !expanded.has(id) && this.neighbours(id).some((n) => !shown.has(n)),
    }
  }

  private edges(shown: Set<string>): GraphEdge[] {
    const edges: GraphEdge[] = []
    for (const child of shown) {
      for (const parent of this.tree.parents.get(child) ?? []) {
        if (shown.has(parent)) edges.push({ id: `kindOf:${child}>${parent}`, source: child, target: parent, kind: "kindOf", label: null, property: null })
      }
    }
    const seen = new Set<string>()
    for (const id of shown) {
      for (const r of this.relations.get(id) ?? []) {
        const edgeId = `relation:${r.property}:${r.source}>${r.target}`
        if (seen.has(edgeId) || !shown.has(r.source) || !shown.has(r.target)) continue
        seen.add(edgeId)
        edges.push({ id: edgeId, source: r.source, target: r.target, kind: "relation", label: r.label, property: r.property })
      }
    }
    return edges
  }

  private index(property: ResourceOut) {
    const id = property.local_id ?? ""
    const label = pickLang(property.data.label as LangMap | undefined, this.lang)?.text ?? id
    const domains = targetsOf(property.data.domain).map((t) => this.nodeId(t))
    if (property.type === DATATYPE_PROPERTY) {
      for (const domain of domains) this.attributes.set(domain, [...(this.attributes.get(domain) ?? []), label])
      return
    }
    if (property.type !== OBJECT_PROPERTY) return
    for (const source of domains) {
      for (const target of targetsOf(property.data.range).map((t) => this.nodeId(t))) {
        const relation = { property: id, label, source, target }
        this.relations.set(source, [...(this.relations.get(source) ?? []), relation])
        if (target !== source) this.relations.set(target, [...(this.relations.get(target) ?? []), relation])
      }
    }
  }

  /** `graphIdOf`, remembering a foreign node's label (its local name) and web address. */
  private nodeId(value: Target): string {
    const id = graphIdOf(this.tree, value)
    if (this.tree.nodes.has(id) || this.foreignLabels.has(id)) return id
    this.foreignLabels.set(id, value.uri ? shortUri(value.uri) : value.ref ?? "")
    if (value.uri) this.foreignUris.set(id, value.uri)
    return id
  }
}

const NODE_WIDTH = 200
const LINE = 20

/** Node height: the label line plus one line per attribute (at most four, then "+n"). */
export function nodeHeight(node: GraphNode): number {
  return 44 + Math.min(node.attributes.length, 5) * LINE
}

/** Positions by dagre (parents above their children); nothing is stored, a dragged node stays moved for the session only. */
export function layoutGraph(graph: OntologyGraph): Map<string, LayoutBox> {
  const g = new dagre.graphlib.Graph({ multigraph: true })
  g.setGraph({ rankdir: "BT", nodesep: 40, ranksep: 80 })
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
