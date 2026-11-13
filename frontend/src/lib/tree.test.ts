import { describe, expect, it } from "vitest"
import { ancestorsOf, buildTree, descendantsOf, filterTree, parentsOf, searchTree } from "@/lib/tree"

const ROWS = [
  { local_id: "R", label: "Root", parent: null, status: "active" },
  { local_id: "B", label: "Beta", parent: "R", status: "active" },
  { local_id: "A", label: "Alpha", parent: "R", status: "deprecated" },
  { local_id: "X", label: "Leaf", parent: "A", status: "active" },
  { local_id: "X", label: "Leaf", parent: "B", status: "active" },
]

describe("tree", () => {
  it("builds roots, sorted children and several parents", () => {
    const tree = buildTree(ROWS)
    expect(tree.roots).toEqual(["R"])
    expect(tree.children.get("R")).toEqual(["A", "B"])
    expect(tree.parents.get("X")).toEqual(["A", "B"])
    expect(tree.nodes.get("A")?.status).toBe("deprecated")
    expect(tree.nodes.size).toBe(4)
  })

  it("follows the first parent for the path and survives cycles", () => {
    expect(ancestorsOf(buildTree(ROWS), "X")).toEqual(["R", "A"])
    const cyclic = buildTree([
      { local_id: "P", label: "P", parent: "Q", status: "active" },
      { local_id: "Q", label: "Q", parent: "P", status: "active" },
    ])
    expect(ancestorsOf(cyclic, "P")).toEqual(["Q"])
  })

  it("filters to matches and their ancestors", () => {
    const { visible, matches } = filterTree(buildTree(ROWS), "lea")
    expect([...matches]).toEqual(["X"])
    expect([...visible].sort()).toEqual(["A", "B", "R", "X"])
  })

  it("lists parents and all descendants, ending at cycles", () => {
    const tree = buildTree(ROWS)
    expect(parentsOf(tree, "X")).toEqual(["A", "B"])
    expect(parentsOf(tree, "R")).toEqual([])
    expect([...descendantsOf(tree, "R")].sort()).toEqual(["A", "B", "X"])
    expect([...descendantsOf(tree, "X")]).toEqual([])
    const cyclic = buildTree([
      { local_id: "P", label: "P", parent: "Q", status: "active" },
      { local_id: "Q", label: "Q", parent: "P", status: "active" },
    ])
    expect([...descendantsOf(cyclic, "P")]).toEqual(["Q"])
  })

  it("searches labels and codes, sorted by label, leaving out excluded entries", () => {
    const tree = buildTree(ROWS)
    expect(searchTree(tree, "a")).toEqual(["A", "B", "X"])
    expect(searchTree(tree, "a", new Set(["A"]))).toEqual(["B", "X"])
    expect(searchTree(tree, " ")).toEqual([])
    expect(searchTree(undefined, "a")).toEqual([])
  })
})
