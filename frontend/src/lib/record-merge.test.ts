import { describe, expect, it } from "vitest"
import { mergeRecords, resolveConflicts } from "@/lib/record-merge"

const base = { name: "A", part: { note: "n", type: { uri: "https://x/1", label: { de: "Eins" } } }, list: [{ v: 1 }] }

describe("mergeRecords", () => {
  it("takes one-sided changes from each side", () => {
    const mine = { ...base, name: "B" }
    const theirs = { ...base, part: { ...base.part, note: "changed" } }
    const result = mergeRecords(base, mine, theirs)
    expect(result.conflicts).toEqual([])
    expect(result.merged).toEqual({ ...base, name: "B", part: { ...base.part, note: "changed" } })
  })

  it("accepts the same change on both sides", () => {
    const both = { ...base, name: "C" }
    expect(mergeRecords(base, both, both)).toEqual({ merged: both, conflicts: [] })
  })

  it("reports different changes of one unit as a conflict and keeps mine", () => {
    const result = mergeRecords(base, { ...base, name: "mine" }, { ...base, name: "theirs" })
    expect(result.conflicts).toEqual([{ pointer: "/name", path: ["name"], mine: "mine", theirs: "theirs" }])
    expect(result.merged.name).toBe("mine")
    expect(resolveConflicts(result, new Set(["/name"])).name).toBe("theirs")
  })

  it("treats repeating lists and concept values as whole units", () => {
    const mine = { ...base, list: [{ v: 1 }, { v: 2 }], part: { ...base.part, type: { uri: "https://x/2", label: { de: "Zwei" } } } }
    const theirs = { ...base, list: [{ v: 3 }] }
    const result = mergeRecords(base, mine, theirs)
    expect(result.conflicts.map((c) => c.pointer)).toEqual(["/list"])
    expect(result.merged.part).toEqual(mine.part) // never mixes uri and label of different concepts
  })

  it("keeps a deletion on one side and resolves a delete/change conflict", () => {
    const deleted = { name: "A", list: base.list }
    expect(mergeRecords(base, base, deleted).merged).toEqual(deleted)
    const result = mergeRecords(base, { ...base, name: "B" }, { part: base.part, list: base.list })
    expect(result.conflicts.map((c) => [c.pointer, c.theirs])).toEqual([["/name", undefined]])
    expect(resolveConflicts(result, new Set(["/name"]))).not.toHaveProperty("name")
  })
})
