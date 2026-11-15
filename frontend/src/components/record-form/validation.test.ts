import { describe, expect, it } from "vitest"
import type { Schema } from "@/components/record-form/schema"
import { RecordSchemaValidator } from "@/components/record-form/validation"
import iris from "@/test/fixtures/iri-samples.json"
import fixture from "@/test/fixtures/record-schemas.json"

/** WP-070 (Q45): the form blocks the same concept/reference IRIs as the backend (shared sample table, generator-made schema). */
const validator = new RecordSchemaValidator(
  fixture.structure as unknown as Schema,
  fixture.conformance as unknown as Schema
)

const records = {
  picked: (uri: string) => ({ type: [{ uri, label: { en: "x" } }] }),
  manual: (uri: string) => ({ type: [{ uri, unverified: true }] }),
  reference: (uri: string) => ({ "P70_documents@Obj": { uri } }),
}

describe("IRIs in records", () => {
  for (const [variant, record] of Object.entries(records)) {
    it.each(iris.valid)(`${variant}: accepts %j`, (iri) => {
      expect(validator.structureErrors(record(iri))).toEqual([])
    })
    it.each(iris.invalid)(`${variant}: blocks %j`, (iri) => {
      expect(validator.structureErrors(record(iri)).length).toBeGreaterThan(0)
    })
  }

  it.each(iris.invalid.filter(Boolean))("a plain uri field is never blocked: %j", (iri) => {
    expect(validator.structureErrors({ site: iri })).toEqual([])
  })
})
