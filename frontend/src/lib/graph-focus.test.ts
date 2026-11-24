import { describe, expect, it } from "vitest"
import { focusOn, showAll } from "@/lib/graph-focus"

type Edge = { source: string; target: string; kind: "kindOf" | "relation" }
const node = (id: string) => ({ id, label: id.toUpperCase() })
const edge = (source: string, target: string, kind: Edge["kind"] = "relation"): Edge => ({ source, target, kind })
const relations = (e: Edge) => e.kind === "relation"
const ids = (graph: { nodes: { id: string }[] }) => graph.nodes.map((n) => n.id)

// a → b → c → d (relations), e → a (relation into a), b is a kind of p; p is a kind of q.
const graph = {
  nodes: ["a", "b", "c", "d", "e", "p", "q"].map(node),
  edges: [
    edge("a", "b"),
    edge("b", "c"),
    edge("c", "d"),
    edge("e", "a"),
    edge("b", "p", "kindOf"),
    edge("p", "q", "kindOf"),
  ],
}

describe("focusOn", () => {
  it("shows the node and those one relation away, in both directions", () => {
    const shown = focusOn(graph, "a", 1, 150, relations)
    expect(ids(shown)).toEqual(["a", "b", "e"])
    expect(shown.edges).toEqual([edge("a", "b"), edge("e", "a")])
    expect(shown.truncated).toBe(false)
  })

  it("adds the next ring at depth 2", () => {
    expect(ids(focusOn(graph, "a", 2, 150, relations))).toEqual(["a", "b", "c", "e"])
  })

  it("does not follow edges that are not relations, but draws them between shown nodes", () => {
    expect(ids(focusOn(graph, "b", 2, 150, relations))).not.toContain("p")
    const both = { ...graph, edges: [...graph.edges, edge("c", "p")] }
    const shown = focusOn(both, "c", 1, 150, relations)
    expect(ids(shown)).toEqual(["b", "c", "d", "p"])
    expect(shown.edges).toContainEqual(edge("b", "p", "kindOf"))
    expect(ids(shown)).not.toContain("q")
  })

  it("stops at the cap, nearest nodes first", () => {
    const star = {
      nodes: [node("hub"), ...Array.from({ length: 10 }, (_, i) => node(`n${i}`))],
      edges: Array.from({ length: 10 }, (_, i) => edge("hub", `n${i}`)),
    }
    const shown = focusOn(star, "hub", 1, 4, relations)
    expect(ids(shown)).toEqual(["hub", "n0", "n1", "n2"])
    expect(shown.truncated).toBe(true)
    expect(focusOn(star, "hub", 1, 11, relations).truncated).toBe(false)
  })

  it("gives an empty graph for an id that is not in it", () => {
    expect(focusOn(graph, "missing", 1, 150, relations)).toEqual({ nodes: [], edges: [], truncated: false })
  })
})

describe("showAll", () => {
  it("shows the whole graph, or its first nodes up to the cap with the edges among them", () => {
    expect(showAll(graph, 150)).toEqual({ ...graph, truncated: false })
    const capped = showAll(graph, 3)
    expect(ids(capped)).toEqual(["a", "b", "c"])
    expect(capped.edges).toEqual([edge("a", "b"), edge("b", "c")])
    expect(capped.truncated).toBe(true)
  })
})
