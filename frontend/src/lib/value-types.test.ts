import { describe, expect, it } from "vitest"
import {
  CRM_TYPE,
  isMarkedTermClass,
  SKOS_CONCEPT,
  storedValue,
  termClassesOf,
  termRoot,
  valueTypeOf,
  withTermMark,
  XSD,
} from "@/lib/value-types"

const datatype = (range?: unknown) => ({ type: "owl:DatatypeProperty", data: range === undefined ? {} : { range } })
const object = (range?: unknown) => ({ type: "owl:ObjectProperty", data: range === undefined ? {} : { range } })
const cls = (local_id: string, subClassOf?: unknown) => ({
  local_id,
  data: subClassOf === undefined ? {} : { subClassOf },
})

describe("value types (WP-124)", () => {
  const terms = termClassesOf([
    cls("MAT", [{ uri: CRM_TYPE }]),
    cls("METAL", [{ ref: "MAT" }]),
    cls("THING"),
    cls("A", [{ ref: "B" }]),
    cls("B", [{ ref: "A" }]),
  ])

  it("finds term classes through other classes of the project; cycles end the walk", () => {
    expect([...terms].sort()).toEqual([CRM_TYPE, SKOS_CONCEPT, "MAT", "METAL"].sort())
    expect(isMarkedTermClass({ subClassOf: [{ uri: SKOS_CONCEPT }] })).toBe(true)
    expect(isMarkedTermClass({ subClassOf: [{ ref: "MAT" }] })).toBe(false)
  })

  it("reads every offered plain value type back from its range", () => {
    for (const [id, name] of [
      ["text", "string"],
      ["integer", "integer"],
      ["decimal", "decimal"],
      ["date", "date"],
      ["boolean", "boolean"],
      ["uri", "anyURI"],
    ]) {
      expect(valueTypeOf(datatype([{ uri: XSD + name }]), terms)).toBe(id)
    }
  })

  it("reads an imported range outside the table, or none, as something else", () => {
    expect(valueTypeOf(datatype([{ uri: "http://www.w3.org/2000/01/rdf-schema#Literal" }]), terms)).toBe("other")
    expect(valueTypeOf(datatype([{ uri: XSD + "dateTime" }]), terms)).toBe("other")
    expect(valueTypeOf(datatype(), terms)).toBe("other")
    expect(valueTypeOf({ type: "skos:Concept", data: {} }, terms)).toBe("other")
  })

  it("tells a term from another thing by the range classes", () => {
    expect(valueTypeOf(object([{ ref: "METAL" }]), terms)).toBe("term")
    expect(valueTypeOf(object([{ uri: SKOS_CONCEPT }]), terms)).toBe("term")
    expect(valueTypeOf(object([{ ref: "MAT" }, { ref: "THING" }]), terms)).toBe("thing")
    expect(valueTypeOf(object(), terms)).toBe("thing")
  })

  it("stores the OWL type and range of each value type", () => {
    expect(storedValue("decimal", [{ ref: "ignored" }])).toEqual({
      type: "owl:DatatypeProperty",
      range: [{ uri: XSD + "decimal" }],
    })
    expect(storedValue("thing", [{ ref: "F" }])).toEqual({ type: "owl:ObjectProperty", range: [{ ref: "F" }] })
    expect(storedValue("other", [])).toBeNull()
  })

  it("marks a class as term class under E55_Type when the model builds on CIDOC CRM, else under skos:Concept", () => {
    expect(termRoot(true)).toBe(CRM_TYPE)
    expect(termRoot(false)).toBe(SKOS_CONCEPT)
    expect(withTermMark([{ ref: "X" }, { uri: SKOS_CONCEPT }], true, CRM_TYPE)).toEqual([
      { ref: "X" },
      { uri: CRM_TYPE },
    ])
    expect(withTermMark([{ ref: "X" }, { uri: CRM_TYPE }], false, CRM_TYPE)).toEqual([{ ref: "X" }])
    expect(withTermMark(undefined, true, SKOS_CONCEPT)).toEqual([{ uri: SKOS_CONCEPT }])
  })
})
