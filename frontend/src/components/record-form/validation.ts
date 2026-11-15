import Ajv2020 from "ajv/dist/2020"
import type { ErrorObject, ValidateFunction } from "ajv"
import type { Schema } from "@/components/record-form/schema"

/** One finding at a JSON pointer, e.g. `/P1_is_identified_by/P190_has_symbolic_content`. */
export type Finding = { path: string; keyword: string }

function findings(errors: ErrorObject[] | null | undefined): Finding[] {
  return (errors ?? []).map((e) => ({
    // `required` and `minItems` report the parent or the list; point at the missing property instead.
    path:
      e.keyword === "required"
        ? `${e.instancePath}/${(e.params as { missingProperty: string }).missingProperty}`
        : e.instancePath,
    keyword: e.keyword,
  }))
}

/**
 * The structure and conformance schemas of the pinned profile (ADR-0017), with the same semantics as the backend's jsonschema:
 * `format` is an annotation only (dirty legacy dates and URIs are accepted; the backend warns), so formats are not validated.
 */
export class RecordSchemaValidator {
  private readonly structure: ValidateFunction
  private readonly conformance: ValidateFunction

  constructor(structure: Schema, conformance: Schema) {
    const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false })
    this.structure = ajv.compile(structure)
    this.conformance = ajv.compile(conformance)
  }

  /** Errors that block saving. A `oneOf` failure is reported once at the value, not per variant. */
  structureErrors(data: unknown): Finding[] {
    if (this.structure(data)) return []
    const all = findings(this.structure.errors)
    const oneOf = new Set(all.filter((f) => f.keyword === "oneOf").map((f) => f.path))
    return all.filter((f) => f.keyword === "oneOf" || ![...oneOf].some((p) => f.path.startsWith(p)))
  }

  /** Missing mandatory/recommended values (the conformance schema's `required`/`minItems`). */
  missing(data: unknown): Finding[] {
    if (this.conformance(data)) return []
    return findings(this.conformance.errors).filter((f) => f.keyword === "required" || f.keyword === "minItems")
  }
}
