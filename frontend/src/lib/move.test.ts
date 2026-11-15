import { describe, expect, it } from "vitest"
import { movedData } from "@/lib/move"

const BROADER = { name: "broader", multi: false }
const SUBCLASS = { name: "subClassOf", multi: true }
const LABEL = { prefLabel: { en: "Metal" } }

describe("move builder", () => {
  it("replaces the single broader term and drops it for the top level", () => {
    const data = { ...LABEL, broader: { ref: "A" } }
    expect(movedData(data, BROADER, { from: "A", to: "B", replace: false })).toEqual({
      ...LABEL,
      broader: { ref: "B" },
    })
    expect(movedData(data, BROADER, { from: null, to: "B", replace: true })).toEqual({
      ...LABEL,
      broader: { ref: "B" },
    })
    expect(movedData(data, BROADER, { from: "A", to: null, replace: false })).toEqual(LABEL)
    expect(movedData(LABEL, BROADER, { from: null, to: "B", replace: false })).toEqual({
      ...LABEL,
      broader: { ref: "B" },
    })
  })

  it("a drag swaps only the parent it was dragged from; onto a parent it already has, it just leaves the old one", () => {
    const data = { subClassOf: [{ ref: "A" }, { ref: "B" }] }
    const once = movedData(data, SUBCLASS, { from: "A", to: "C", replace: false })
    expect(once).toEqual({ subClassOf: [{ ref: "B" }, { ref: "C" }] })
    expect(movedData(once, SUBCLASS, { from: "B", to: "C", replace: false })).toEqual({ subClassOf: [{ ref: "C" }] })
    expect(movedData({ subClassOf: [{ ref: "C" }] }, SUBCLASS, { from: "C", to: null, replace: false })).toEqual({})
  })

  it('"Move to…" replaces every parent in the project and keeps parents outside it', () => {
    const data = { subClassOf: [{ ref: "A" }, { uri: "http://example.org/E" }, { ref: "B" }] }
    expect(movedData(data, SUBCLASS, { from: null, to: "D", replace: true })).toEqual({
      subClassOf: [{ uri: "http://example.org/E" }, { ref: "D" }],
    })
    expect(movedData(data, SUBCLASS, { from: null, to: null, replace: true })).toEqual({
      subClassOf: [{ uri: "http://example.org/E" }],
    })
    expect(movedData({ subClassOf: [{ ref: "A" }] }, SUBCLASS, { from: null, to: null, replace: true })).toEqual({})
  })

  it("adds a class outside the project by its web address, once (WP-118)", () => {
    const data = { subClassOf: [{ ref: "A" }] }
    const E = "http://example.org/E"
    const once = movedData(data, SUBCLASS, { from: null, to: E, replace: false, external: true })
    expect(once).toEqual({ subClassOf: [{ ref: "A" }, { uri: E }] })
    expect(movedData(once, SUBCLASS, { from: null, to: E, replace: false, external: true })).toEqual(once)
  })
})
