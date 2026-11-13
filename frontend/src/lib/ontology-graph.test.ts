import { describe, expect, it } from "vitest"
import type { ResourceOut, TreeNode } from "@/api/app/types.gen"
import { layoutGraph, NODE_CAP, OntologyGraphBuilder, relationWithout } from "@/lib/ontology-graph"
import { buildTree } from "@/lib/tree"

const row = (local_id: string, parent: string | null, label = local_id): TreeNode => ({ local_id, parent, label, status: "active" })
const property = (local_id: string, type: string, label: string, domain: unknown, range?: unknown): ResourceOut => ({
  local_id, type, uri: null, status: "active", replaced_by: null, created_at: "", updated_at: "",
  data: { label: { en: label, de: `${label} (de)` }, domain, range },
})

// Thing > Actor > Person; Thing > Event; Person —carried out→ Event; Event —took place at→ (CRM) E53; Person has "name".
const tree = buildTree([row("thing", null, "Thing"), row("actor", "thing", "Actor"), row("person", "actor", "Person"), row("event", "thing", "Event")])
const properties = [
  property("carried", "owl:ObjectProperty", "carried out", { ref: "person" }, { ref: "event" }),
  property("place", "owl:ObjectProperty", "took place at", { ref: "event" }, { uri: "http://www.cidoc-crm.org/cidoc-crm/E53_Place" }),
  property("name", "owl:DatatypeProperty", "name", { ref: "person" }, { uri: "http://www.w3.org/2001/XMLSchema#string" }),
  property("loose", "owl:ObjectProperty", "without domain", null, { ref: "event" }),
]

describe("OntologyGraphBuilder", () => {
  const builder = new OntologyGraphBuilder(tree, properties, "en")

  it("shows a class with its parents, children and relations", () => {
    const graph = builder.build(["actor"])
    expect(graph.nodes.map((n) => n.id).sort()).toEqual(["actor", "person", "thing"])
    expect(graph.edges.map((e) => e.id).sort()).toEqual(["kindOf:actor>thing", "kindOf:person>actor"])

    const person = builder.build(["person"])
    expect(person.nodes.map((n) => n.id).sort()).toEqual(["actor", "event", "person"])
    expect(person.edges).toContainEqual({ id: "relation:carried:person>event", source: "person", target: "event", kind: "relation", label: "carried out", property: "carried" })
    expect(person.nodes.find((n) => n.id === "person")?.attributes).toEqual(["name"])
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
    expect(expanded.nodes.map((n) => n.id)).toEqual(expect.arrayContaining(["thing", "foreign:http://www.cidoc-crm.org/cidoc-crm/E53_Place"]))
    expect(expanded.edges.map((e) => e.id)).toContain("kindOf:event>thing")
  })

  it("shows targets outside the project as muted nodes with their local name, never expandable", () => {
    const graph = builder.build(["event"])
    const place = graph.nodes.find((n) => n.foreign)
    expect(place).toMatchObject({ label: "E53_Place", foreign: true, uri: "http://www.cidoc-crm.org/cidoc-crm/E53_Place", expandable: false })
    expect(builder.neighbours(place!.id)).toEqual([])
    expect(graph.edges.find((e) => e.target === place!.id)?.label).toBe("took place at")
  })

  it("ignores properties without a domain and unknown start classes", () => {
    expect(builder.build(["event"]).edges.map((e) => e.label)).not.toContain("without domain")
    expect(builder.build(["missing"]).nodes).toEqual([])
  })

  it("never shows more than the cap, even for 500 classes", () => {
    const rows = [row("root", null), ...Array.from({ length: 499 }, (_, i) => row(`c${i}`, "root"))]
    const big = new OntologyGraphBuilder(buildTree(rows), [], "en")
    const graph = big.build(["root"])
    expect(graph.nodes).toHaveLength(NODE_CAP)
    expect(graph.truncated).toBe(true)
    expect(graph.edges.every((e) => graph.nodes.some((n) => n.id === e.source) && graph.nodes.some((n) => n.id === e.target))).toBe(true)
    expect(big.build(["c1"]).truncated).toBe(false)
  })
})

describe("relationWithout (WP-118)", () => {
  const E53 = "http://www.cidoc-crm.org/cidoc-crm/E53_Place"
  it("drops the domain and range that name the edge's ends and keeps the rest", () => {
    const data = { label: { en: "took place at" }, domain: { ref: "event" }, range: { uri: E53 } }
    expect(relationWithout(tree, data, "event", `foreign:${E53}`)).toEqual({ label: { en: "took place at" } })
  })

  it("keeps an end that was changed meanwhile", () => {
    const data = { domain: { ref: "actor" }, range: { ref: "event" } }
    expect(relationWithout(tree, data, "person", "event")).toEqual({ domain: { ref: "actor" } })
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
})
