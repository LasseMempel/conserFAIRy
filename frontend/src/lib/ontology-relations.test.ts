import { describe, expect, it } from "vitest"
import { relationWith, relationWithout } from "@/lib/ontology-relations"
import { buildTree } from "@/lib/tree"

const row = (local_id: string, parent: string | null) => ({ local_id, parent, label: local_id, status: "active" })
// Thing > Actor > Person; Thing > Event.
const tree = buildTree([row("thing", null), row("actor", "thing"), row("person", "actor"), row("event", "thing")])

describe("relationWithout (WP-118)", () => {
  const E53 = "http://www.cidoc-crm.org/cidoc-crm/E53_Place"
  it("drops the domain and range that name the edge's ends and keeps the rest", () => {
    const data = { label: { en: "took place at" }, domain: [{ ref: "event" }], range: [{ uri: E53 }] }
    expect(relationWithout(tree, data, "event", `foreign:${E53}`)).toEqual({ label: { en: "took place at" } })
  })

  it("keeps an end that was changed meanwhile", () => {
    const data = { domain: [{ ref: "actor" }], range: [{ ref: "event" }] }
    expect(relationWithout(tree, data, "person", "event")).toEqual({ domain: [{ ref: "actor" }] })
  })

  it("removes only the class of the side that lists several (WP-132 D3)", () => {
    const data = { domain: [{ ref: "actor" }, { ref: "person" }], range: [{ ref: "event" }] }
    expect(relationWithout(tree, data, "actor", "event")).toEqual({
      domain: [{ ref: "person" }],
      range: [{ ref: "event" }],
    })
    const values = { domain: [{ ref: "actor" }], range: [{ ref: "event" }, { uri: E53 }] }
    expect(relationWithout(tree, values, "actor", `foreign:${E53}`)).toEqual({
      domain: [{ ref: "actor" }],
      range: [{ ref: "event" }],
    })
  })

  it("removes the end the user chose when both sides list several", () => {
    const data = { domain: [{ ref: "actor" }, { ref: "person" }], range: [{ ref: "event" }, { ref: "thing" }] }
    expect(relationWithout(tree, data, "actor", "event", "range")).toEqual({
      domain: data.domain,
      range: [{ ref: "thing" }],
    })
    expect(relationWithout(tree, data, "actor", "event", "domain")).toEqual({
      domain: [{ ref: "person" }],
      range: data.range,
    })
  })
})

describe("relationWith (WP-132)", () => {
  it("adds both classes to the lists, each once", () => {
    const data = { label: { en: "carried out" }, domain: [{ ref: "person" }], range: [{ ref: "event" }] }
    expect(relationWith(tree, data, { ref: "actor" }, { ref: "event" })).toEqual({
      label: { en: "carried out" },
      domain: [{ ref: "person" }, { ref: "actor" }],
      range: [{ ref: "event" }],
    })
    expect(relationWith(tree, {}, { ref: "actor" }, { uri: "https://example.org/X" })).toEqual({
      domain: [{ ref: "actor" }],
      range: [{ uri: "https://example.org/X" }],
    })
  })
})
