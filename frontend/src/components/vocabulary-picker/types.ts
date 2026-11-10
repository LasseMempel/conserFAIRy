/** Concept field values (ADR-0008, ADR-0021; domain model § Resource data format). WP-024 stores these in records. */
export type PickedConcept = { uri: string; label: Record<string, string>; unverified?: false }
export type ManualUri = { uri: string; label?: Record<string, string>; unverified: true }
export type FreeText = { text: string; lang?: string }
export type ConceptValue = PickedConcept | ManualUri | FreeText

/** A profile binding (domain model § Profiles and records); without `source` the source is found by scheme URI. */
export type Binding = {
  source?: number | null
  scheme: string
  roots?: string[]
  select?: "leaf" | "any"
  allow_manual?: boolean
}

export function isFreeText(value: ConceptValue): value is FreeText {
  return "text" in value
}

/** Scheme and ontology IRIs are written with and without a trailing `/` or `#` (backend `same_iri`). */
export function sameIri(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b) && a!.replace(/[/#]+$/, "") === b!.replace(/[/#]+$/, "")
}
