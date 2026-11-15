import { describe, expect, it } from "vitest"
import type { PropertyOut } from "@/api/app/types.gen"
import { formFields, fromData, newValues, placeHierarchyError, toData } from "@/lib/resource-form"

const prop = (name: string, patch: Partial<PropertyOut> = {}): PropertyOut => ({
  name,
  iri: `x:${name}`,
  group: "x",
  kind: "literal",
  lang: false,
  multi: false,
  visible: false,
  derived: false,
  csv_header: name,
  ...patch,
})
const PROPERTIES = [
  prop("prefLabel", { lang: true }),
  prop("altLabel", { lang: true, multi: true }),
  prop("notation"),
  prop("source", { multi: true }),
  prop("homepage", { kind: "uri" }),
  prop("seeAlso", { kind: "uri", multi: true }),
  prop("creator", { kind: "agent", multi: true }),
  prop("broader", { kind: "ref" }),
  prop("exactMatch", { kind: "ref", multi: true }),
  prop("narrower", { kind: "ref", multi: true, derived: true }),
]
const FIELDS = formFields(PROPERTIES)

describe("resource form model", () => {
  it("has a field for every stored property, without derived ones and the code", () => {
    expect(FIELDS.map((f) => f.name)).toEqual([
      "prefLabel",
      "altLabel",
      "source",
      "homepage",
      "seeAlso",
      "creator",
      "broader",
      "exactMatch",
    ])
  })

  it("round-trips every kind and keeps the keys it does not show", () => {
    const data = {
      prefLabel: { de: "Metall", en: "Metal" },
      altLabel: { de: ["Metalle"] },
      notation: "ABC123",
      source: ["Getty"],
      homepage: "https://example.org",
      seeAlso: ["https://a.example"],
      creator: [{ name: "Jane", orcid: "0000-0002-1825-0097" }],
      broader: { ref: "R" },
      exactMatch: [{ uri: "https://vocab.getty.edu/aat/1" }, { ref: "Q" }],
    }
    const { values, rest } = fromData(FIELDS, data)
    expect(rest).toEqual({ notation: "ABC123" })
    expect(toData(FIELDS, values, rest)).toEqual(data)
  })

  it("gives missing values the empty shape of their input", () => {
    const { values } = fromData(FIELDS, {})
    expect(values).toEqual({
      prefLabel: {},
      altLabel: {},
      source: [],
      homepage: "",
      seeAlso: [],
      creator: [],
      broader: null,
      exactMatch: [],
    })
    expect(toData(FIELDS, values)).toEqual({})
  })

  it("drops empty texts, list entries, languages and references", () => {
    const values = {
      prefLabel: { de: "  Eisen ", en: "" },
      altLabel: { de: ["", " Fe "], en: [""] },
      source: ["", "x"],
      homepage: " ",
      seeAlso: [""],
      creator: [{ name: "" }, { name: "Max" }],
      broader: { ref: "" },
      exactMatch: [{ uri: "" }, { ref: "Q" }],
    }
    expect(toData(FIELDS, values)).toEqual({
      prefLabel: { de: "Eisen" },
      altLabel: { de: ["Fe"] },
      source: ["x"],
      creator: [{ name: "Max" }],
      exactMatch: [{ ref: "Q" }],
    })
  })

  it("prefills the parent of a new entry, single or repeatable", () => {
    expect(newValues(FIELDS, "broader", "M").broader).toEqual({ ref: "M" })
    expect(newValues(FIELDS, "exactMatch", "M").exactMatch).toEqual([{ ref: "M" }])
    expect(newValues(FIELDS, "broader", null).broader).toBeNull()
  })

  it("puts a hierarchy error at the parent field", () => {
    const problem = {
      message: "The entry would end up below itself.",
      details: ["“Eisen” would end up below itself."],
      fields: {},
      technical: [],
    }
    expect(placeHierarchyError(problem, { code: "resource.hierarchy" }, "broader")).toMatchObject({
      message: null,
      details: [],
      fields: { broader: "“Eisen” would end up below itself." },
    })
    expect(placeHierarchyError(problem, { code: "resource.invalid" }, "broader")).toBe(problem)
  })
})
