import type { GraphNode as ApiNode, GraphOut, PropertyOut } from "@/api/app/types.gen"
import { children, childUi, langText, type JsonObject, type RootUi } from "@/components/record-form/schema"

/** Where a node lives, seen from the documentation project: `here`, `project` (another one the viewer can read), `web` (a web address,
 * or an entry the viewer cannot read). */
export type Place = "here" | "project" | "web"

/** A node of the documentation graph (WP-231): entries are keyed by project and local id, so the same record has one id whether it
 * came from this project's graph or from a term's; addresses by their URI. */
export type EntryNode = {
  id: string
  label: string
  kind: ApiNode["kind"]
  place: Place
  slug: string | null
  localId: string | null
  /** The address of an outer node (only in the technical details). */
  uri: string | null
}
export type EntryLine = {
  id: string
  source: string
  target: string
  name: string | null
  label: Record<string, string> | null
}
export type EntryGraph = { nodes: EntryNode[]; edges: EntryLine[]; truncated: boolean }
/** What a focus fetches: the entry's own project and its local id there. */
export type Target = { slug: string; localId: string; label: string }

/** At most this many nodes in one answer (the server's `NEIGHBOURHOOD_CAP`, WP-234 D3). */
export const GRAPH_CAP = 500

export const entryKey = (slug: string, localId: string) => `${slug}:${localId}`

function nodeOf(node: ApiNode, queried: string, home: string, unnamed: string): EntryNode {
  const slug = node.outside ? node.slug : queried
  const localId = node.outside ? node.local_id : node.id
  const entry = slug && localId ? { slug, localId } : null
  return {
    id: entry ? entryKey(entry.slug, entry.localId) : node.id,
    label: node.name ?? unnamed,
    kind: node.kind,
    place: !entry ? "web" : entry.slug === home ? "here" : "project",
    slug: entry?.slug ?? null,
    localId: entry?.localId ?? null,
    uri: node.outside ? node.id : null,
  }
}

/**
 * The answer of `GET projects/{queried}/graph` as seen from the documentation project `home`: ids made comparable across projects;
 * around an entry of another project, records of a third project are left out, so a term shows the records of this project that use
 * it (WP-231 Out of scope); around an entry of `home`, every linked record stays. `unnamed`: the label of an address.
 */
export function toEntryGraph(out: GraphOut, queried: string, home: string, unnamed: string): EntryGraph {
  const ids = new Map<string, EntryNode>()
  for (const raw of out.nodes) {
    const node = nodeOf(raw, queried, home, unnamed)
    const start = raw.id === out.start
    const elsewhere = queried !== home && node.kind === "record" && node.slug !== home && node.slug !== queried
    if (start || !elsewhere) ids.set(raw.id, node)
  }
  const edges = out.lines.flatMap((line, index) => {
    const [source, target] = [ids.get(line.source), ids.get(line.target)]
    if (!source || !target) return []
    return [
      { id: `${index}:${line.property}`, source: source.id, target: target.id, name: line.name, label: line.label },
    ]
  })
  return { nodes: [...ids.values()], edges, truncated: out.truncated }
}

/** What the panel hides (WP-235): nodes by id (the records of hidden classes), and terms with web addresses unless `terms`. */
export type GraphFilter = { hidden: ReadonlySet<string>; terms: boolean }

/** The graph without the hidden nodes and their lines, before layout; `keep` (the selected node) never disappears. */
export function filterGraph(graph: EntryGraph, filter: GraphFilter, keep: string | null): EntryGraph {
  const outer = (node: EntryNode) => node.kind === "term" || node.kind === "address"
  const nodes = graph.nodes.filter(
    (node) => node.id === keep || !(filter.hidden.has(node.id) || (!filter.terms && outer(node)))
  )
  if (nodes.length === graph.nodes.length) return graph
  const ids = new Set(nodes.map((node) => node.id))
  return { ...graph, nodes, edges: graph.edges.filter((line) => ids.has(line.source) && ids.has(line.target)) }
}

/** The rings around `focus` (0: the focus, 1: its neighbours …) over the lines in both directions; unreached nodes are left out. */
export function ringsOf(graph: EntryGraph, focus: string): Map<string, number> {
  const rings = new Map([[focus, 0]])
  let ring = [focus]
  for (let step = 1; ring.length; step++) {
    const next: string[] = []
    for (const { source, target } of graph.edges) {
      for (const [from, to] of [
        [source, target],
        [target, source],
      ])
        if (ring.includes(from) && !rings.has(to)) {
          rings.set(to, step)
          next.push(to)
        }
    }
    ring = next
  }
  return rings
}

export const NODE_WIDTH = 180
const LEAF_RADIUS = 170
const RING_GAP = 300

/** Points on a circle of `radius` around the origin, evenly apart, starting at the top. */
function circle(count: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / Math.max(count, 1) - Math.PI / 2
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
}

/** The nodes in the order a walk over the lines meets them, one connected part after the other, so linked nodes come together. */
function walkOrder(graph: EntryGraph): string[] {
  const next = new Map<string, string[]>()
  for (const { source, target } of graph.edges) {
    next.set(source, [...(next.get(source) ?? []), target])
    next.set(target, [...(next.get(target) ?? []), source])
  }
  const order: string[] = []
  const seen = new Set<string>()
  for (const { id } of graph.nodes) {
    if (seen.has(id)) continue
    seen.add(id)
    for (let i = order.push(id) - 1; i < order.length; i++) {
      for (const other of (next.get(order[i]) ?? []).filter((n) => !seen.has(n))) {
        seen.add(other)
        order.push(other)
      }
    }
  }
  return order
}

/** Without a focus (a whole project, WP-234): the nodes in walk order on circles around the middle, each as full as fits. */
function packed(graph: EntryGraph): Map<string, { x: number; y: number }> {
  const order = walkOrder(graph)
  const places = new Map<string, { x: number; y: number }>()
  for (let ring = 0, at = 0; at < order.length; ring++) {
    const room = ring === 0 ? 1 : Math.floor((2 * Math.PI * ring * RING_GAP) / (NODE_WIDTH + 60))
    const ids = order.slice(at, at + room)
    circle(ids.length, ring * RING_GAP).forEach((point, i) => places.set(ids[i], point))
    at += room
  }
  return places
}

/** Places on the canvas: the focus in the middle, its leaves close around it, every further ring on a wider circle; without a focus
 * every node on circles that fill from the middle. */
export function placeGraph(graph: EntryGraph, focus: string | null, leaves: number) {
  if (focus === null) return { places: packed(graph), leaves: [] }
  const rings = ringsOf(graph, focus)
  const byRing = new Map<number, string[]>()
  for (const node of graph.nodes) {
    const ring = rings.get(node.id) ?? Math.max(1, ...rings.values()) + 1
    byRing.set(ring, [...(byRing.get(ring) ?? []), node.id])
  }
  const places = new Map<string, { x: number; y: number }>()
  for (const [ring, ids] of byRing) {
    const radius = ring === 0 ? 0 : (leaves ? LEAF_RADIUS : 0) + ring * RING_GAP
    circle(ids.length, radius).forEach((point, i) => places.set(ids[i], point))
  }
  return { places, leaves: circle(leaves, LEAF_RADIUS) }
}

export type Leaf = { label: string; value: string }
/** At most this many leaves around the selected node (D3); the rest opens with its page. */
export const LEAF_CAP = 12

/** A web address or another `scheme:` value without spaces (a text like "Note: …" is no address). */
const ADDRESS = /^[a-z][a-z0-9+.-]*:\S+$/i
const isScalar = (value: unknown) => ["string", "number", "boolean"].includes(typeof value) && value !== ""

/** A plain value as text: text, numbers, dates and yes/no, or a list of them; null for links, parts and addresses (they are nodes, or
 * technical). `word`: the text of one value (a choice's label, "yes"/"no"), null when it is an address. */
function plainText(value: unknown, word: (one: string | number | boolean) => string | null = String): string | null {
  const values = Array.isArray(value) ? value : [value]
  if (!values.length || !values.every(isScalar)) return null
  const words = values.map((one) => word(one as string | number | boolean))
  return words.every((w) => w !== null) ? words.join("; ") : null
}

/**
 * The plain values of a record as "field name: value", in the class form's order (only fields with a name in the form): a choice
 * shows its label, yes/no its word (`yesNo`); web addresses, links and parts are left out (ADR-0023: addresses only in the technical
 * details).
 */
export function recordLeaves(data: JsonObject, ui: RootUi, lang: string, yesNo: (value: boolean) => string): Leaf[] {
  return children(ui).flatMap((key) => {
    const field = childUi(ui, key)
    const label = langText(field["ui:title"], lang)
    const word = (one: string | number | boolean) => {
      if (typeof one === "boolean") return yesNo(one)
      const choice = field["ui:options"]?.find((option) => option.value === String(one))
      const text = langText(choice?.label, lang)
      if (text) return text
      return typeof one === "string" && ADDRESS.test(one) ? null : String(one)
    }
    const value = plainText(data[key], word)
    return label && value !== null ? [{ label, value }] : []
  })
}

/** At most `LEAF_CAP` leaves; `more` counts the rest. */
export function capLeaves(all: Leaf[]): { leaves: Leaf[]; more: number } {
  return { leaves: all.slice(0, LEAF_CAP), more: Math.max(0, all.length - LEAF_CAP) }
}

/** Names and codes are never leaves: the name is the node, a code is technical (ADR-0023). */
const NOT_LEAVES = new Set(["prefLabel", "label", "notation"])

/** The plain values of a term, class or property (registry kind `literal`), language maps in the viewer's language. */
export function entryLeaves(
  data: JsonObject,
  properties: PropertyOut[],
  lang: string,
  name: (property: string) => string
): Leaf[] {
  return properties.flatMap((property) => {
    if (property.kind !== "literal" || NOT_LEAVES.has(property.name)) return []
    const raw = data[property.name]
    const map = property.lang && raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null
    const value = plainText(map ? (map[lang] ?? map.en ?? Object.values(map)[0]) : raw)
    return value !== null ? [{ label: name(property.name), value }] : []
  })
}

/** Where a node's page is, by kind; addresses have none (their address shows in the technical details). */
const PAGES: Record<Exclude<ApiNode["kind"], "address">, string> = {
  record: "records/",
  term: "concepts?item=",
  class: "classes?item=",
  property: "properties?item=",
}

/** The app page of a readable entry (a record's own page, else its project's list with it selected); null for an address. */
export function pageOf(node: EntryNode): string | null {
  if (!node.slug || !node.localId || node.kind === "address") return null
  return `/p/${node.slug}/${PAGES[node.kind]}${encodeURIComponent(node.localId)}`
}
