import { describe, expect, it } from "vitest"
import type { Schema } from "@/components/record-form/schema"
import { mergeRecords as merge, resolveConflicts } from "@/lib/record-merge"

const text: Schema = { type: "string" }
const STRUCTURE: Schema = {
  type: "object",
  properties: {
    name: text,
    part: { type: "object", properties: { note: text, type: { $ref: "#/$defs/concept" } } },
    list: { type: "array", items: { type: "object", properties: { v: { type: "integer" } } } },
    object: { $ref: "#/$defs/reference" },
    section: { type: "object", properties: { identifier: text, text, uri: text, ref: text, note: text } },
    title: { type: "object", properties: { "@value": text, lang: text } },
  },
}
const mergeRecords = (base: Record<string, unknown>, mine: Record<string, unknown>, theirs: Record<string, unknown>) =>
  merge(base, mine, theirs, STRUCTURE)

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
    const mine = {
      ...base,
      list: [{ v: 1 }, { v: 2 }],
      part: { ...base.part, type: { uri: "https://x/2", label: { de: "Zwei" } } },
    }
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

  it("takes value objects from the schema: references are whole, sections with value-like field names are not (AUDIT-22)", () => {
    const start = {
      object: { identifier: "INV-1" },
      section: { identifier: "S-1", text: "t", uri: "u", ref: "r", note: "n" },
    }
    const mine = { object: { ref: "rec-2" }, section: { ...start.section, identifier: "S-2", text: "mine" } }
    const theirs = { object: { identifier: "INV-1" }, section: { ...start.section, uri: "theirs", note: "theirs" } }
    const result = mergeRecords(start, mine, theirs)
    expect(result.conflicts).toEqual([])
    expect(result.merged).toEqual({
      object: { ref: "rec-2" },
      section: { identifier: "S-2", text: "mine", uri: "theirs", ref: "r", note: "theirs" },
    })
    const both = mergeRecords(start, { ...start, object: { ref: "a" } }, { ...start, object: { identifier: "INV-9" } })
    expect(both.conflicts.map((c) => c.pointer)).toEqual(["/object"])
  })

  it("merges the own value and the inner steps of a field separately (@value nodes)", () => {
    const start = { title: { "@value": "T", lang: "de" } }
    const result = mergeRecords(
      start,
      { title: { "@value": "Mine", lang: "de" } },
      { title: { "@value": "T", lang: "en" } }
    )
    expect(result).toEqual({ merged: { title: { "@value": "Mine", lang: "en" } }, conflicts: [] })
  })

  it("without a schema every object is a section", () => {
    const result = merge(
      { c: { uri: "a", label: "A" } },
      { c: { uri: "b", label: "A" } },
      { c: { uri: "a", label: "Z" } }
    )
    expect(result.merged).toEqual({ c: { uri: "b", label: "Z" } })
  })
})
