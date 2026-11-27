import { describe, expect, it } from "vitest"
import type { GraphOut, PropertyOut } from "@/api/app/types.gen"
import type { RootUi } from "@/components/record-form/schema"
import {
  capLeaves,
  entryLeaves,
  filterGraph,
  pageOf,
  placeGraph,
  recordLeaves,
  ringsOf,
  toEntryGraph,
} from "@/lib/entry-graph"

const node = (id: string, kind: string, outer?: { slug: string | null; local_id: string | null }) => ({
  id,
  name: id.toUpperCase(),
  kind,
  outside: Boolean(outer),
  slug: outer?.slug ?? null,
  local_id: outer?.local_id ?? null,
})
const line = (source: string, target: string) => ({
  source,
  target,
  property: "p",
  inverse: false,
  name: null,
  label: null,
})
const out = (start: string, nodes: unknown[], lines: unknown[]) =>
  ({ start, nodes, lines, truncated: false }) as GraphOut

describe("toEntryGraph (WP-231)", () => {
  it("keys an entry by project and local id, whichever project's graph it came from; addresses by their URI", () => {
    const home = toEntryGraph(
      out("vase", [node("vase", "record"), node("https://v/glass", "term", { slug: "voc", local_id: "glass" })], []),
      "doc",
      "doc",
      "Web address"
    )
    const term = toEntryGraph(
      out("glass", [node("glass", "term"), node("https://d/vase", "record", { slug: "doc", local_id: "vase" })], []),
      "voc",
      "doc",
      "Web address"
    )
    expect(home.nodes.map((n) => [n.id, n.place])).toEqual([
      ["doc:vase", "here"],
      ["voc:glass", "project"],
    ])
    expect(term.nodes.map((n) => [n.id, n.place])).toEqual([
      ["voc:glass", "project"],
      ["doc:vase", "here"],
    ])
    const web = toEntryGraph(
      out("vase", [node("https://web", "address", { slug: null, local_id: null })], []),
      "doc",
      "doc",
      "W"
    )
    expect(web.nodes[0]).toMatchObject({ id: "https://web", place: "web", uri: "https://web", slug: null })
  })

  it("leaves out records of a third project around another project's entry, never around one of this project", () => {
    const third = node("https://o/cup", "record", { slug: "other", local_id: "cup" })
    const around = (slug: string) =>
      toEntryGraph(out("x", [node("x", "term"), third], [line("https://o/cup", "x")]), slug, "doc", "W")
    expect(around("voc").nodes.map((n) => n.id)).toEqual(["voc:x"])
    expect(around("voc").edges).toEqual([])
    expect(around("doc").nodes.map((n) => n.id)).toEqual(["doc:x", "other:cup"])
  })

  it("counts rings in both directions", () => {
    const graph = toEntryGraph(
      out("a", [node("a", "record"), node("b", "record"), node("c", "record")], [line("b", "a"), line("b", "c")]),
      "doc",
      "doc",
      "W"
    )
    expect([...ringsOf(graph, "doc:a")]).toEqual([
      ["doc:a", 0],
      ["doc:b", 1],
      ["doc:c", 2],
    ])
  })
})

describe("placeGraph without a focus (WP-234)", () => {
  it("places every node of a whole project once, linked ones next to each other, with no leaves", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `n${i}`)
    const graph = {
      nodes: ids.map((id) => ({
        id,
        label: id,
        kind: "record" as const,
        place: "here" as const,
        slug: "d",
        localId: id,
        uri: null,
      })),
      edges: [{ id: "e", source: "n0", target: "n29", name: null, label: null }],
      truncated: false,
    }
    const { places, leaves } = placeGraph(graph, null, 0)
    expect(leaves).toEqual([])
    expect(places.size).toBe(30)
    expect(new Set([...places.values()].map(({ x, y }) => `${Math.round(x)}:${Math.round(y)}`)).size).toBe(30)
    expect(Math.hypot(places.get("n0")!.x, places.get("n0")!.y)).toBe(0)
    expect(Math.hypot(places.get("n29")!.x, places.get("n29")!.y)).toBe(300) // the linked node in the first ring
  })
})

describe("leaves (WP-231 D3)", () => {
  const ui = {
    "ui:order": ["name", "note", "flag", "unit", "site", "part", "untitled"],
    name: { "ui:title": { en: "Name" } },
    note: { "ui:title": { en: "Note" } },
    flag: { "ui:title": { en: "Flag" } },
    unit: { "ui:title": { en: "Unit" }, "ui:options": [{ value: "https://u/m", label: { en: "metre" } }] },
    site: { "ui:title": { en: "Site" } },
    part: { "ui:title": { en: "Part" } },
    untitled: {},
  } as RootUi

  it("a record's plain values in form order: choices by label, yes/no as words; no addresses, parts or unnamed fields", () => {
    const data = {
      name: "Vase",
      note: "Note: cracked",
      flag: false,
      unit: "https://u/m",
      site: "https://museum.example/1",
      part: [{ text: "x" }],
      untitled: "y",
    }
    expect(recordLeaves(data, ui, "en", (yes) => (yes ? "Yes" : "No"))).toEqual([
      { label: "Name", value: "Vase" },
      { label: "Note", value: "Note: cracked" },
      { label: "Flag", value: "No" },
      { label: "Unit", value: "metre" },
    ])
  })

  it("an entry's literal values in the viewer's language, never its name, code or links", () => {
    const prop = (name: string, kind = "literal", lang = true) => ({ name, kind, lang }) as PropertyOut
    const data = {
      prefLabel: { en: "Glass" },
      notation: "G1",
      definition: { en: "A hard material", de: "Ein harter Stoff" },
      altLabel: { de: ["Glas", "Kristall"] },
      broader: { ref: "x" },
    }
    const properties = [
      prop("prefLabel"),
      prop("notation", "literal", false),
      prop("definition"),
      prop("altLabel"),
      prop("broader", "ref"),
    ]
    expect(entryLeaves(data, properties, "de", (name) => name)).toEqual([
      { label: "definition", value: "Ein harter Stoff" },
      { label: "altLabel", value: "Glas; Kristall" },
    ])
  })

  it("keeps at most 12 and counts the rest", () => {
    const all = Array.from({ length: 15 }, (_, i) => ({ label: `f${i}`, value: "v" }))
    expect(capLeaves(all).leaves).toHaveLength(12)
    expect(capLeaves(all).more).toBe(3)
    expect(capLeaves(all.slice(0, 2)).more).toBe(0)
  })
})

describe("pageOf", () => {
  it("opens a record's page or the entry selected in its list; an address has none", () => {
    const base = { id: "", label: "", place: "project" as const, uri: null }
    expect(pageOf({ ...base, kind: "record", slug: "doc", localId: "VASE22" })).toBe("/p/doc/records/VASE22")
    expect(pageOf({ ...base, kind: "term", slug: "voc", localId: "https://v/a b" })).toBe(
      "/p/voc/concepts?item=https%3A%2F%2Fv%2Fa%20b"
    )
    expect(pageOf({ ...base, kind: "address", slug: null, localId: null })).toBeNull()
  })
})

describe("filterGraph (WP-235)", () => {
  const graph = toEntryGraph(
    out(
      "vase",
      [
        node("vase", "record"),
        node("lid", "record"),
        node("https://v/glass", "term", { slug: "voc", local_id: "glass" }),
        node("https://web/x", "address", { slug: null, local_id: null }),
      ],
      [line("vase", "lid"), line("vase", "https://v/glass"), line("lid", "https://web/x")]
    ),
    "doc",
    "doc",
    "Web address"
  )
  const ids = (g: typeof graph) => [g.nodes.map((n) => n.id), g.edges.map((e) => `${e.source}>${e.target}`)]

  it("leaves the graph as it is when nothing is hidden", () => {
    expect(filterGraph(graph, { hidden: new Set(), terms: true }, null)).toBe(graph)
  })

  it("takes out hidden nodes with their lines, and terms with web addresses unless shown", () => {
    expect(ids(filterGraph(graph, { hidden: new Set(["doc:lid"]), terms: true }, null))).toEqual([
      ["doc:vase", "voc:glass", "https://web/x"],
      ["doc:vase>voc:glass"],
    ])
    expect(ids(filterGraph(graph, { hidden: new Set(), terms: false }, null))).toEqual([
      ["doc:vase", "doc:lid"],
      ["doc:vase>doc:lid"],
    ])
  })

  it("never takes out the selected node", () => {
    const kept = filterGraph(graph, { hidden: new Set(["doc:vase"]), terms: false }, "doc:vase")
    expect(kept.nodes.map((n) => n.id)).toEqual(["doc:vase", "doc:lid"])
  })
})
