import { describe, expect, it } from "vitest"
import type { ResourceOut, TreeNode } from "@/api/app/types.gen"
import { OntologyGraphBuilder } from "@/lib/ontology-graph"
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

  it("builds the whole graph: every class level by level from the roots, then the targets outside the project", () => {
    const graph = builder.build()
    expect(graph.nodes.map((n) => n.id)).toEqual([
      "thing",
      "actor",
      "event",
      "person",
      "foreign:http://www.cidoc-crm.org/cidoc-crm/E53_Place",
    ])
    expect(graph.edges.map((e) => e.id).sort()).toEqual([
      "kindOf:actor>thing",
      "kindOf:event>thing",
      "kindOf:person>actor",
      "relation:carried:person>event",
      "relation:place:event>foreign:http://www.cidoc-crm.org/cidoc-crm/E53_Place",
    ])
    expect(graph.edges).toContainEqual({
      id: "relation:carried:person>event",
      source: "person",
      target: "event",
      kind: "relation",
      label: "carried out",
      property: "carried",
      askEnd: false,
      reverse: null,
    })
    expect(graph.nodes.find((n) => n.id === "person")?.attributes).toEqual(["name"])
  })

  it("draws an edge per pair of a property with several classes (WP-132)", () => {
    const union = property(
      "met",
      "owl:ObjectProperty",
      "met",
      [{ ref: "actor" }, { ref: "person" }],
      [{ ref: "event" }]
    )
    const graph = new OntologyGraphBuilder(tree, [union], "en").build()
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
    expect(new OntologyGraphBuilder(tree, [both], "en").build().edges.find((e) => e.property === "met")?.askEnd).toBe(
      true
    )
  })

  it('draws a relation made as "another thing" in the new-property form (WP-124)', () => {
    const made = storedValue("thing", [{ ref: "event" }])!
    const relation = property("made", made.type, "made by", [{ ref: "person" }], made.range)
    const graph = new OntologyGraphBuilder(tree, [...properties, relation], "en").build()
    expect(graph.edges).toContainEqual(
      expect.objectContaining({ id: "relation:made:person>event", kind: "relation", label: "made by" })
    )
    const weight = storedValue("decimal", [])!
    const value = property("weight", weight.type, "weight", [{ ref: "person" }], weight.range)
    const plain = new OntologyGraphBuilder(tree, [value], "en").build()
    expect(plain.edges.some((e) => e.property === "weight")).toBe(false)
    expect(plain.nodes.find((n) => n.id === "person")?.attributes).toEqual(["weight"])
  })

  it("labels relations in the chosen language", () => {
    const graph = new OntologyGraphBuilder(tree, properties, "de").build()
    expect(graph.edges.find((e) => e.kind === "relation")?.label).toBe("carried out (de)")
  })

  it("shows targets outside the project as muted nodes with their local name", () => {
    const graph = builder.build()
    const place = graph.nodes.find((n) => n.kind === "foreign")
    expect(place).toMatchObject({
      label: "E53_Place",
      kind: "foreign",
      uri: "http://www.cidoc-crm.org/cidoc-crm/E53_Place",
    })
    expect(graph.edges.find((e) => e.target === place!.id)?.label).toBe("took place at")
  })

  it("lists properties without a domain apart instead of drawing them (WP-128)", () => {
    expect(builder.build().edges.map((e) => e.label)).not.toContain("without domain")
    expect(builder.general).toEqual([{ id: "loose", label: "without domain" }])
  })
})

describe("what the graph leaves out (WP-128)", () => {
  const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
  // CRM E1 > E77 > E39 Actor (taken copies) > Person (own) > Old person (deprecated); Person —owns→ E22 (taken copy).
  const takenRows = [
    row(`${CRM}E1`, null, "CRM Entity"),
    row(`${CRM}E77`, `${CRM}E1`, "Persistent Item"),
    row(`${CRM}E39`, `${CRM}E77`, "Actor"),
    row(`${CRM}E22`, `${CRM}E1`, "Human-Made Object"),
    row("person", `${CRM}E39`, "Person"),
    { ...row("old", "person", "Old person"), status: "deprecated" },
  ]
  const taken = buildTree(takenRows)
  const owns = property("owns", "owl:ObjectProperty", "owns", [{ ref: "person" }], [{ uri: `${CRM}E22` }])
  const gone = { ...property("gone", "owl:DatatypeProperty", "gone", [{ ref: "person" }]), status: "deprecated" }
  const aged = property("aged", "owl:ObjectProperty", "aged", [{ ref: "old" }], [{ ref: "person" }])
  const items = [owns, gone, aged]
  const imported = (id: string) => id.startsWith(CRM)
  const ids = (graph: { nodes: { id: string }[] }) => graph.nodes.map((n) => n.id).sort()

  it("hides classes and properties no longer in use by default, with their edges and values", () => {
    const graph = new OntologyGraphBuilder(taken, items, "en").build()
    expect(ids(graph)).not.toContain("old")
    expect(graph.edges.map((e) => e.property)).not.toContain("aged")
    expect(graph.nodes.find((n) => n.id === "person")!.attributes).toEqual([])

    const all = new OntologyGraphBuilder(taken, items, "en", { deprecated: true }).build()
    expect(ids(all)).toContain("old")
    expect(all.nodes.find((n) => n.id === "person")!.attributes).toEqual(["gone"])
  })

  it("hides the classes of built-on data models that are only parents; those the model uses stay as part of it (WP-193 D4)", () => {
    const graph = new OntologyGraphBuilder(taken, items, "en", { foreign: false, imported }).build()
    expect(ids(graph)).toEqual([`${CRM}E22`, "person"])
    expect(graph.edges.map((e) => e.kind)).toEqual(["relation"])
    expect(graph.nodes.find((n) => n.id === `${CRM}E22`)).toMatchObject({
      label: "Human-Made Object",
      kind: "builtOn",
      uri: null,
    })

    const shown = new OntologyGraphBuilder(taken, items, "en", { foreign: true, imported }).build()
    expect(ids(shown)).toEqual([`${CRM}E1`, `${CRM}E22`, `${CRM}E39`, `${CRM}E77`, "person"])
    expect(shown.nodes.find((n) => n.id === `${CRM}E39`)).toMatchObject({ kind: "builtOn" })
  })

  it("keeps a class taken in on its own, and a parent the model relates to", () => {
    const alone = buildTree([...takenRows, row(`${CRM}E5`, null, "Event")])
    const lone = new OntologyGraphBuilder(alone, [], "en", { foreign: false, imported }).build()
    expect(ids(lone)).toContain(`${CRM}E5`)

    const toActor = property("knows", "owl:ObjectProperty", "knows", [{ ref: "person" }], [{ uri: `${CRM}E39` }])
    const related = new OntologyGraphBuilder(taken, [toActor], "en", { foreign: false, imported }).build()
    expect(ids(related)).toEqual([`${CRM}E22`, `${CRM}E39`, "person"])
    expect(related.edges.map((e) => e.kind).sort()).toEqual(["kindOf", "relation"])
  })
})

describe("kinds of classes (WP-193 D2)", () => {
  const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
  const kinds = buildTree([
    row(`${CRM}E55`, null, "Type"),
    row("material", `${CRM}E55`, "Material"),
    row("object", null),
  ])
  const used = property("made", "owl:ObjectProperty", "made of", [{ ref: "object" }], [{ ref: "material" }])
  const outside = property("at", "owl:ObjectProperty", "at", [{ ref: "object" }], [{ uri: `${CRM}E53_Place` }])

  it("tells own classes, term classes, classes of built-on data models and targets outside apart", () => {
    const terms = new Set([`${CRM}E55`, "material"])
    const imported = (id: string) => id.startsWith(CRM)
    const graph = new OntologyGraphBuilder(kinds, [used, outside], "en", { imported }, terms).build()
    expect(Object.fromEntries(graph.nodes.map((n) => [n.label, n.kind]))).toEqual({
      Type: "builtOn",
      Material: "term",
      object: "own",
      E53_Place: "foreign",
    })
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
    const graph = new OntologyGraphBuilder(tree, pair({ ref: "P1i" }, { ref: "P1" }), "en").build()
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
    const graph = new OntologyGraphBuilder(tree, pair(undefined, { ref: "P1" }), "en").build()
    expect(graph.edges.filter((e) => e.kind === "relation").map((e) => [e.property, e.label])).toEqual([
      ["P1", "is identified by / identifies"],
    ])
  })

  it("keeps properties without an inverse as their own edges", () => {
    const graph = new OntologyGraphBuilder(tree, pair(undefined, undefined), "en").build()
    expect(
      graph.edges
        .filter((e) => e.kind === "relation")
        .map((e) => e.property)
        .sort()
    ).toEqual(["P1", "P1i"])
  })
})
