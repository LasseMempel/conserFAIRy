import { describe, expect, it } from "vitest"
import type { ResourceOut, TreeNode } from "@/api/app/types.gen"
import { labelLines, layoutGraph, nodeHeight, type LayoutBox } from "@/lib/graph-layout"
import { OntologyGraphBuilder, type GraphNode } from "@/lib/ontology-graph"
import { buildTree } from "@/lib/tree"

const row = (local_id: string, parent: string | null, label = local_id): TreeNode => ({
  local_id,
  parent,
  label,
  status: "active",
})
const property = (local_id: string, type: string, label: string, domain: unknown, range?: unknown): ResourceOut => ({
  local_id,
  type,
  uri: null,
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "",
  data: { label: { en: label }, domain, range },
})

/** Pairs of boxes that overlap. */
function overlaps(boxes: LayoutBox[]): [LayoutBox, LayoutBox][] {
  return boxes.flatMap((one, i) =>
    boxes
      .slice(i + 1)
      .filter(
        (other) =>
          one.x < other.x + other.width &&
          other.x < one.x + one.width &&
          one.y < other.y + other.height &&
          other.y < one.y + one.height
      )
      .map((other): [LayoutBox, LayoutBox] => [one, other])
  )
}

/** A KuR-sized data model (fixtures/seeds/kur-ontologie.ttl: 30 own classes on 11 CRM classes, 41 properties): long German labels,
 * classes with several parents, relations of every length between them and values on most classes. Deterministic. */
function kurSized() {
  const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
  const crm = Array.from({ length: 11 }, (_, i) => `${CRM}E${i + 1}`)
  const words = [
    "Konservierungs- und Restaurierungsmaßnahme",
    "Zustand",
    "Probe",
    "Untersuchungsmethode",
    "Schadensphänomen",
  ]
  const rows = crm.map((id, i) => row(id, i ? crm[Math.floor((i - 1) / 3)] : null, `CRM class ${i + 1}`))
  for (let i = 0; i < 30; i++) {
    const label = `${words[i % words.length]} ${i}`
    rows.push(row(`k${i}`, i < 10 ? crm[1 + (i % 10)] : `k${(i * 7) % i}`, label))
    if (i % 6 === 5) rows.push(row(`k${i}`, crm[i % 11], label))
  }
  const relations = Array.from({ length: 30 }, (_, i) =>
    property(
      `p${i}`,
      "owl:ObjectProperty",
      i % 3 ? "hat Teil" : "wurde durchgeführt an mit Methode",
      [{ ref: `k${i}` }],
      [{ ref: i % 4 ? `k${(i * 11 + 3) % 30}` : crm[i % 11] }]
    )
  )
  const values = Array.from({ length: 11 }, (_, i) =>
    property(`v${i}`, "owl:DatatypeProperty", `Wert ${i}`, [{ ref: `k${(i * 5) % 30}` }])
  )
  return { tree: buildTree(rows), properties: [...relations, ...values], imported: (id: string) => id.startsWith(CRM) }
}

describe("layoutGraph", () => {
  const tree = buildTree([row("thing", null), row("actor", "thing"), row("person", "actor"), row("event", "thing")])
  const carried = property("carried", "owl:ObjectProperty", "carried out", [{ ref: "person" }], [{ ref: "event" }])

  it("places every node, parents above their children", () => {
    const graph = new OntologyGraphBuilder(tree, [carried], "en").build()
    const positions = layoutGraph(graph)
    expect([...positions.keys()]).toEqual(graph.nodes.map((n) => n.id))
    expect(positions.get("thing")!.y).toBeLessThan(positions.get("actor")!.y)
    expect(positions.get("actor")!.y).toBeLessThan(positions.get("person")!.y)
  })

  it("keeps boxes of long-named, connected classes apart (WP-127)", () => {
    const long = (id: string, parent: string | null) =>
      row(id, parent, `Konservierungs- und Restaurierungsmaßnahme ${id}`)
    const big = buildTree([long("a", null), long("b", "a"), long("c", "a"), long("d", "a"), long("e", "b")])
    const links = [property("r", "owl:ObjectProperty", "wurde durchgeführt an", [{ ref: "c" }], [{ ref: "d" }])]
    const boxes = [...layoutGraph(new OntologyGraphBuilder(big, links, "en").build()).values()]
    expect(boxes).toHaveLength(5)
    expect(overlaps(boxes)).toEqual([])
  })

  it.each([false, true])(
    "draws a KuR-sized graph without overlapping boxes (WP-193; built-on classes shown: %s)",
    (foreign) => {
      const { tree: kur, properties, imported } = kurSized()
      const graph = new OntologyGraphBuilder(kur, properties, "en", { foreign, imported }).build()
      expect(graph.nodes.length).toBeGreaterThanOrEqual(30)
      for (const editable of [false, true]) expect(overlaps([...layoutGraph(graph, editable).values()])).toEqual([])
    }
  )
})

describe("node size (WP-127)", () => {
  it("wraps long labels to two lines at most", () => {
    expect(labelLines("Person")).toBe(1)
    expect(labelLines("Konservierungs- und Restaurierungsmaßnahme")).toBe(2)
    expect(labelLines("Konservierungsmaßnahmendokumentationseintrag")).toBe(2)
    expect(labelLines("a very long class name that would need four lines in the node")).toBe(2)
  })

  it("grows by one line for a second label line and per listed value", () => {
    const node = (label: string, attributes: string[] = []): GraphNode => ({
      id: label,
      label,
      kind: "own",
      uri: null,
      deprecated: false,
      attributes,
    })
    const short = nodeHeight(node("Person"))
    expect(nodeHeight(node("Konservierungs- und Restaurierungsmaßnahme"))).toBe(short + 20)
    expect(nodeHeight(node("Person", ["name", "born"]))).toBe(short + 44)
    expect(nodeHeight(node("Person", Array(9).fill("x")))).toBe(short + 104)
    expect(nodeHeight(node("Person"), true)).toBe(short + 28)
  })
})
