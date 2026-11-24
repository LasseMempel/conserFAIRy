import { describe, expect, it } from "vitest"
import { entryLabel, namesOf, type NameSources } from "@/lib/entry-names"

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const sources: NameSources = {
  own: (id) => ({ obj: "Objekt", [`${CRM}E55_Type`]: "E55 Type" })[id] ?? null,
  builtOn: (uri) => (uri === `${CRM}E22_Human-Made_Object` ? { en: "E22 Human-Made Object" } : null),
  lang: "en",
}

describe("namesOf (WP-129)", () => {
  it("names own parents, taken copies, built-on and outside classes in plain words", () => {
    const value = [
      { ref: "obj" },
      { uri: `${CRM}E55_Type` },
      { uri: `${CRM}E22_Human-Made_Object` },
      { uri: "https://example.org/onto/P12_Thing" },
    ]
    expect(namesOf(value, sources)).toEqual([
      { id: "obj", label: "Objekt", place: "own" },
      { id: `${CRM}E55_Type`, label: "Type", place: "own" },
      { id: `${CRM}E22_Human-Made_Object`, label: "Human-Made Object", place: "builtOn" },
      { id: "https://example.org/onto/P12_Thing", label: "Thing", place: "outside" },
    ])
  })

  it("reads a single value and ignores empty ones", () => {
    expect(namesOf({ ref: "obj" }, sources)).toHaveLength(1)
    expect(namesOf(undefined, sources)).toEqual([])
    expect(namesOf([{}, null], sources)).toEqual([])
  })
})

describe("entryLabel (WP-129)", () => {
  it("keeps own labels, drops the code of a taken copy and never falls back to an address", () => {
    expect(entryLabel("obj", { de: "Objekt" }, "de")).toBe("Objekt")
    expect(entryLabel(`${CRM}E22_Human-Made_Object`, { en: "E22 Human-Made Object" }, "en")).toBe("Human-Made Object")
    expect(entryLabel(`${CRM}E22_Human-Made_Object`, undefined, "en")).toBe("Human-Made_Object")
    expect(entryLabel("C7", undefined, "en")).toBe("C7")
  })
})
