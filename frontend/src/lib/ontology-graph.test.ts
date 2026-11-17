import { describe, expect, it } from "vitest"
import type { ResourceOut, TreeNode } from "@/api/app/types.gen"
import { labelLines, layoutGraph, nodeHeight } from "@/lib/graph-layout"
import { NODE_CAP, OntologyGraphBuilder } from "@/lib/ontology-graph"
import { buildTree } from "@/lib/tree"
import { storedValue } from "@/lib/value-types"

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
  data: { label: { en: label, de: `${label} (de)` }, domain, range },
})

// Thing > Actor > Person; Thing > Event; Person —carried out→ Event; Event —took place at→ (CRM) E53; Person has "name".
const tree = buildTree([
  row("thing", null, "Thing"),
  row("actor", "thing", "Actor"),
  row("person", "actor", "Person"),
  row("event", "thing", "Event"),
])
const properties = [
  property("carried", "owl:ObjectProperty", "carried out", [{ ref: "person" }], [{ ref: "event" }]),
  property(
    "place",
    "owl:ObjectProperty",
    "took place at",
    [{ ref: "event" }],
    [{ uri: "http://www.cidoc-crm.org/cidoc-crm/E53_Place" }]
  ),
  property(
    "name",
    "owl:DatatypeProperty",
    "name",
    [{ ref: "person" }],
    [{ uri: "http://www.w3.org/2001/XMLSchema#string" }]
  ),
  property("loose", "owl:ObjectProperty", "without domain", null, [{ ref: "event" }]),
]

describe("OntologyGraphBuilder", () => {
  const builder = new OntologyGraphBuilder(tree, properties, "en")

  it("shows a class with its parents, children and relations", () => {
    const graph = builder.build(["actor"])
    expect(graph.nodes.map((n) => n.id).sort()).toEqual(["actor", "person", "thing"])
    expect(graph.edges.map((e) => e.id).sort()).toEqual(["kindOf:actor>thing", "kindOf:person>actor"])

    const person = builder.build(["person"])
    expect(person.nodes.map((n) => n.id).sort()).toEqual(["actor", "event", "person"])
    expect(person.edges).toContainEqual({
      id: "relation:carried:person>event",
      source: "person",
      target: "event",
      kind: "relation",
      label: "carried out",
      property: "carried",
      askEnd: false,
      reverse: null,
    })
    expect(person.nodes.find((n) => n.id === "person")?.attributes).toEqual(["name"])
  })

  it("draws an edge per pair of a property with several classes (WP-132)", () => {
    const union = property(
      "met",
      "owl:ObjectProperty",
      "met",
      [{ ref: "actor" }, { ref: "person" }],
      [{ ref: "event" }]
    )
    const graph = new OntologyGraphBuilder(tree, [union], "en").build(["actor"])
    const met = graph.edges.filter((e) => e.property === "met")
    expect(met.map((e) => e.id).sort()).toEqual(["relation:met:actor>event", "relation:met:person>event"])
    expect(met.every((e) => !e.askEnd)).toBe(true)
    const both = property(
      "met",
      "owl:ObjectProperty",
      "met",
      [{ ref: "actor" }, { ref: "person" }],
      [{ ref: "event" }, { ref: "thing" }]
    )
    expect(
      new OntologyGraphBuilder(tree, [both], "en").build(["actor"]).edges.find((e) => e.property === "met")?.askEnd
    ).toBe(true)
  })

  it('draws a relation made as "another thing" in the new-property form (WP-124)', () => {
    const made = storedValue("thing", [{ ref: "event" }])!
    const relation = property("made", made.type, "made by", [{ ref: "person" }], made.range)
    const graph = new OntologyGraphBuilder(tree, [...properties, relation], "en").build(["person"])
    expect(graph.edges).toContainEqual(
      expect.objectContaining({ id: "relation:made:person>event", kind: "relation", label: "made by" })
    )
    const weight = storedValue("decimal", [])!
    const value = property("weight", weight.type, "weight", [{ ref: "person" }], weight.range)
    const plain = new OntologyGraphBuilder(tree, [value], "en").build(["person"])
    expect(plain.edges.some((e) => e.property === "weight")).toBe(false)
    expect(plain.nodes.find((n) => n.id === "person")?.attributes).toEqual(["weight"])
  })

  it("labels relations in the chosen language", () => {
    const graph = new OntologyGraphBuilder(tree, properties, "de").build(["person"])
    expect(graph.edges.find((e) => e.kind === "relation")?.label).toBe("carried out (de)")
  })

  it("expands a node by adding its neighbourhood and marks what can still grow", () => {
    const start = builder.build(["person"])
    expect(start.nodes.find((n) => n.id === "person")?.expandable).toBe(false)
    expect(start.nodes.find((n) => n.id === "event")?.expandable).toBe(true)
    const expanded = builder.build(["person", "event"])
    expect(expanded.nodes.map((n) => n.id)).toEqual(
      expect.arrayContaining(["thing", "foreign:http://www.cidoc-crm.org/cidoc-crm/E53_Place"])
    )
    expect(expanded.edges.map((e) => e.id)).toContain("kindOf:event>thing")
  })

  it("shows targets outside the project as muted nodes with their local name, never expandable", () => {
    const graph = builder.build(["event"])
    const place = graph.nodes.find((n) => n.foreign)
    expect(place).toMatchObject({
      label: "E53_Place",
      foreign: true,
      uri: "http://www.cidoc-crm.org/cidoc-crm/E53_Place",
      expandable: false,
    })
    expect(builder.neighbours(place!.id)).toEqual([])
    expect(graph.edges.find((e) => e.target === place!.id)?.label).toBe("took place at")
  })

  it("lists properties without a domain apart instead of drawing them (WP-128)", () => {
    expect(builder.build(["event"]).edges.map((e) => e.label)).not.toContain("without domain")
    expect(builder.general).toEqual([{ id: "loose", label: "without domain" }])
  })

  it("starts at the roots when no start class is known", () => {
    expect(builder.build(["missing"]).nodes.map((n) => n.id)).toEqual(["thing", "actor", "event"])
  })

  it("never shows more than the cap, even for 500 classes", () => {
    const rows = [row("root", null), ...Array.from({ length: 499 }, (_, i) => row(`c${i}`, "root"))]
    const big = new OntologyGraphBuilder(buildTree(rows), [], "en")
    const graph = big.build(["root"])
    expect(graph.nodes).toHaveLength(NODE_CAP)
    expect(graph.truncated).toBe(true)
    expect(
      graph.edges.every((e) => graph.nodes.some((n) => n.id === e.source) && graph.nodes.some((n) => n.id === e.target))
    ).toBe(true)
    expect(big.build(["c1"]).truncated).toBe(false)
  })
})

describe("what the graph leaves out (WP-128)", () => {
  const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
  // CRM E1 > E77 > E39 Actor (taken copies) > Person (own) > Old person (deprecated); Person —owns→ E22 (taken copy).
  const taken = buildTree([
    row(`${CRM}E1`, null, "CRM Entity"),
    row(`${CRM}E77`, `${CRM}E1`, "Persistent Item"),
    row(`${CRM}E39`, `${CRM}E77`, "Actor"),
    row(`${CRM}E22`, `${CRM}E1`, "Human-Made Object"),
    row("person", `${CRM}E39`, "Person"),
    { ...row("old", "person", "Old person"), status: "deprecated" },
  ])
  const owns = property("owns", "owl:ObjectProperty", "owns", [{ ref: "person" }], [{ uri: `${CRM}E22` }])
  const gone = { ...property("gone", "owl:DatatypeProperty", "gone", [{ ref: "person" }]), status: "deprecated" }
  const aged = property("aged", "owl:ObjectProperty", "aged", [{ ref: "old" }], [{ ref: "person" }])
  const items = [owns, gone, aged]
  const imported = (id: string) => id.startsWith(CRM)
  const ids = (graph: { nodes: { id: string }[] }) => graph.nodes.map((n) => n.id).sort()

  it("hides classes and properties no longer in use by default, with their edges and values", () => {
    const graph = new OntologyGraphBuilder(taken, items, "en").build(["person"])
    expect(ids(graph)).not.toContain("old")
    expect(graph.edges.map((e) => e.property)).not.toContain("aged")
    expect(graph.nodes.find((n) => n.id === "person")!.attributes).toEqual([])

    const all = new OntologyGraphBuilder(taken, items, "en", { deprecated: true }).build(["person"])
    expect(ids(all)).toContain("old")
    expect(all.nodes.find((n) => n.id === "person")!.attributes).toEqual(["gone"])
  })

  it("hides the classes of built-on data models except those that end a relation, which stay muted", () => {
    const graph = new OntologyGraphBuilder(taken, items, "en", { foreign: false, imported }).build([])
    expect(ids(graph)).toEqual([`${CRM}E22`, "person"])
    expect(graph.edges.map((e) => e.kind)).toEqual(["relation"])
    expect(graph.nodes.find((n) => n.id === `${CRM}E22`)).toMatchObject({
      label: "Human-Made Object",
      foreign: true,
      own: false,
      uri: `${CRM}E22`,
      expandable: false,
    })

    const shown = new OntologyGraphBuilder(taken, items, "en", { foreign: true, imported }).build(["person"])
    expect(ids(shown)).toEqual([`${CRM}E22`, `${CRM}E39`, "person"])
    expect(shown.nodes.find((n) => n.id === `${CRM}E39`)).toMatchObject({ foreign: false, own: false })
  })
})

describe("inverse pairs (WP-133 D2)", () => {
  const withInverse = (p: ResourceOut, inverseOf: unknown) => ({ ...p, data: { ...p.data, inverseOf } })
  const pair = (first: unknown, second: unknown) => [
    withInverse(
      property("P1", "owl:ObjectProperty", "is identified by", [{ ref: "thing" }], [{ ref: "event" }]),
      first
    ),
    withInverse(property("P1i", "owl:ObjectProperty", "identifies", [{ ref: "event" }], [{ ref: "thing" }]), second),
  ]

  it("draws a pair stated in both directions as one edge, from the code that sorts first", () => {
    const graph = new OntologyGraphBuilder(tree, pair({ ref: "P1i" }, { ref: "P1" }), "en").build(["thing"])
    const relations = graph.edges.filter((e) => e.kind === "relation")
    expect(relations).toEqual([
      {
        id: "relation:P1:thing>event",
        source: "thing",
        target: "event",
        kind: "relation",
        label: "is identified by / identifies",
        property: "P1",
        askEnd: false,
        reverse: "identifies",
      },
    ])
  })

  it("draws the edge in the direction of the property that does not carry inverseOf", () => {
    const graph = new OntologyGraphBuilder(tree, pair(undefined, { ref: "P1" }), "en").build(["thing"])
    expect(graph.edges.filter((e) => e.kind === "relation").map((e) => [e.property, e.label])).toEqual([
      ["P1", "is identified by / identifies"],
    ])
  })

  it("keeps properties without an inverse as their own edges", () => {
    const graph = new OntologyGraphBuilder(tree, pair(undefined, undefined), "en").build(["thing"])
    expect(
      graph.edges
        .filter((e) => e.kind === "relation")
        .map((e) => e.property)
        .sort()
    ).toEqual(["P1", "P1i"])
  })
})

describe("layoutGraph", () => {
  it("places every node, parents above their children", () => {
    const graph = new OntologyGraphBuilder(tree, properties, "en").build(["actor"])
    const positions = layoutGraph(graph)
    expect([...positions.keys()].sort()).toEqual(["actor", "person", "thing"])
    expect(positions.get("thing")!.y).toBeLessThan(positions.get("actor")!.y)
    expect(positions.get("actor")!.y).toBeLessThan(positions.get("person")!.y)
  })

  it("keeps boxes of long-named, connected classes apart (WP-127)", () => {
    const long = (id: string, parent: string | null) =>
      row(id, parent, `Konservierungs- und Restaurierungsmaßnahme ${id}`)
    const big = buildTree([long("a", null), long("b", "a"), long("c", "a"), long("d", "a"), long("e", "b")])
    const links = [property("r", "owl:ObjectProperty", "wurde durchgeführt an", [{ ref: "c" }], [{ ref: "d" }])]
    const boxes = [...layoutGraph(new OntologyGraphBuilder(big, links, "en").build(["a", "b"])).values()]
    expect(boxes).toHaveLength(5)
    for (const [i, one] of boxes.entries()) {
      for (const other of boxes.slice(i + 1)) {
        const apart =
          one.x + one.width <= other.x ||
          other.x + other.width <= one.x ||
          one.y + one.height <= other.y ||
          other.y + other.height <= one.y
        expect(apart).toBe(true)
      }
    }
  })
})

describe("node size (WP-127)", () => {
  it("wraps long labels to two lines at most", () => {
    expect(labelLines("Person")).toBe(1)
    expect(labelLines("Konservierungs- und Restaurierungsmaßnahme")).toBe(2)
    expect(labelLines("Konservierungsmaßnahmendokumentationseintrag")).toBe(2)
    expect(labelLines("a very long class name that would need four lines in the node")).toBe(2)
  })

  it("grows by one line for a second label line and per listed value", () => {
    const node = (label: string, attributes: string[] = []) => ({
      id: label,
      label,
      foreign: false,
      uri: null,
      deprecated: false,
      own: true,
      attributes,
      expandable: false,
    })
    const short = nodeHeight(node("Person"))
    expect(nodeHeight(node("Konservierungs- und Restaurierungsmaßnahme"))).toBe(short + 20)
    expect(nodeHeight(node("Person", ["name", "born"]))).toBe(short + 44)
    expect(nodeHeight(node("Person", Array(9).fill("x")))).toBe(short + 104)
    expect(nodeHeight(node("Person"), true)).toBe(short + 28)
  })
})
