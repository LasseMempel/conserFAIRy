import { useMemo } from "react"
import { compact, type Json, type JsonObject, type Schema } from "@/components/record-form/schema"
import { RecordSchemaValidator } from "@/components/record-form/validation"

export type RecordFindings = {
  /** The data to save: the form state without empty values and rows. */
  data: JsonObject
  errors: ReadonlySet<string>
  missing: ReadonlySet<string>
}

/** Live validation of the form state against the pinned profile's schemas (structure blocks saving, missing values are hints). */
export function useRecordFindings(
  structure: Schema | undefined,
  conformance: Schema | undefined,
  raw: Json
): RecordFindings {
  const validator = useMemo(
    () => (structure && conformance ? new RecordSchemaValidator(structure, conformance) : null),
    [structure, conformance]
  )
  return useMemo(() => {
    const data = (compact(raw) as JsonObject | undefined) ?? {}
    if (!validator) return { data, errors: new Set<string>(), missing: new Set<string>() }
    return {
      data,
      errors: new Set(validator.structureErrors(data).map((f) => f.path)),
      missing: new Set(validator.missing(data).map((f) => f.path)),
    }
  }, [validator, raw])
}
