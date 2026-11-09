import Ajv, { type ErrorObject } from "ajv"
import addFormats from "ajv-formats"
import conformance from "./fixtures/conformance.schema.json"
import structure from "./fixtures/structure.schema.json"

/** One finding at a JSON pointer, e.g. "/object/identifier/value". */
export interface Finding {
  path: string
  keyword: string
}

function findings(errors: ErrorObject[] | null | undefined): Finding[] {
  return (errors ?? []).map((e) => ({
    // `required` reports the parent; point at the missing property instead.
    path: e.keyword === "required" ? `${e.instancePath}/${(e.params as { missingProperty: string }).missingProperty}` : e.instancePath,
    keyword: e.keyword,
  }))
}

/** Structure errors block saving; conformance issues are hints (ADR-0017). Same schemas as the backend (jsonschema). */
export class RecordValidator {
  private readonly structure
  private readonly conformance

  constructor() {
    const ajv = new Ajv({ allErrors: true, strict: false })
    addFormats(ajv)
    this.structure = ajv.compile(structure)
    this.conformance = ajv.compile(conformance)
  }

  structureErrors(data: unknown): Finding[] {
    return this.structure(data) ? [] : findings(this.structure.errors)
  }

  /** Only what the conformance schema adds; structure problems are reported separately. */
  conformanceIssues(data: unknown): Finding[] {
    return this.conformance(data) ? [] : findings(this.conformance.errors)
  }
}

export const recordValidator = new RecordValidator()
