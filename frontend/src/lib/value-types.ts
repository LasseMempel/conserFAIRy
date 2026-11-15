import type { Ref } from "@/lib/resource-form"

/**
 * "What is entered here?" (WP-124): the value types a property offers in plain words, the stored OWL type and range of each, and
 * the read-back of a stored property. Term classes follow ADR-0029 § 4: subclasses of `crm:E55_Type` or `skos:Concept`.
 */
export const XSD = "http://www.w3.org/2001/XMLSchema#"
export const CRM_TYPE = "http://www.cidoc-crm.org/cidoc-crm/E55_Type"
export const SKOS_CONCEPT = "http://www.w3.org/2004/02/skos/core#Concept"
export const TERM_ROOTS: readonly string[] = [CRM_TYPE, SKOS_CONCEPT]

const DATATYPE = "owl:DatatypeProperty"
const OBJECT = "owl:ObjectProperty"

export type ValueTypeId = "text" | "integer" | "decimal" | "date" | "boolean" | "uri" | "term" | "thing" | "other"
/** `range`: the XSD datatype of a plain value; term and thing take classes instead. */
export type ValueType = { id: ValueTypeId; type: string; range?: string }

/** The offered value types, in the order of the choice (D1); "other" is only read back, never offered. */
export const VALUE_TYPES: ValueType[] = [
  { id: "text", type: DATATYPE, range: XSD + "string" },
  { id: "integer", type: DATATYPE, range: XSD + "integer" },
  { id: "decimal", type: DATATYPE, range: XSD + "decimal" },
  { id: "date", type: DATATYPE, range: XSD + "date" },
  { id: "boolean", type: DATATYPE, range: XSD + "boolean" },
  { id: "uri", type: DATATYPE, range: XSD + "anyURI" },
  { id: "term", type: OBJECT },
  { id: "thing", type: OBJECT },
]

/** A plain value (stored as a datatype property): it has no reverse name (WP-150). */
export function isPlainValue(id: ValueTypeId): boolean {
  return VALUE_TYPES.find((v) => v.id === id)?.type === DATATYPE
}

/** A stored reference as the id the tree and the term classes use: the local id, or the full address of an outside entry. */
export function refId(ref: unknown): string | undefined {
  if (!ref || typeof ref !== "object") return undefined
  const { ref: local, uri } = ref as Ref
  return local || uri || undefined
}

export function refIds(value: unknown): string[] {
  return (Array.isArray(value) ? value : value ? [value] : []).map(refId).filter((id): id is string => Boolean(id))
}

type ClassRow = { local_id: string | null; data: Record<string, unknown> }

/** Whether a class is marked as a term class itself (one of the term roots among its direct superclasses). */
export function isMarkedTermClass(data: Record<string, unknown>): boolean {
  return refIds(data.subClassOf).some((id) => TERM_ROOTS.includes(id))
}

/** The term roots plus every class of the project below one of them (through other classes of the project, cycles end the walk). */
export function termClassesOf(classes: ClassRow[]): Set<string> {
  const terms = new Set(TERM_ROOTS)
  const parents = new Map(
    classes.filter((c) => c.local_id).map((c) => [c.local_id as string, refIds(c.data.subClassOf)])
  )
  let grew = true
  while (grew) {
    grew = false
    for (const [id, ups] of parents) {
      if (!terms.has(id) && ups.some((up) => terms.has(up))) {
        terms.add(id)
        grew = true
      }
    }
  }
  return terms
}

/** The superclass a new term class gets: `crm:E55_Type` when the data model builds on CIDOC CRM, else `skos:Concept`. */
export function termRoot(buildsOnCrm: boolean): string {
  return buildsOnCrm ? CRM_TYPE : SKOS_CONCEPT
}

/** The superclasses of a class with its term mark set or removed (the other superclasses stay as they are). */
export function withTermMark(subClassOf: unknown, marked: boolean, root: string): Ref[] {
  const kept = (Array.isArray(subClassOf) ? (subClassOf as Ref[]) : []).filter(
    (ref) => !TERM_ROOTS.includes(refId(ref) ?? "")
  )
  return marked ? [...kept, { uri: root }] : kept
}

/** The value type of a stored property; a datatype range outside the table (or none) is "other", shown with its address. */
export function valueTypeOf(
  resource: { type: string; data: Record<string, unknown> },
  terms: ReadonlySet<string>
): ValueTypeId {
  const ranges = refIds(resource.data.range)
  if (resource.type === DATATYPE) {
    const found = ranges.length === 1 ? VALUE_TYPES.find((v) => v.range === ranges[0]) : undefined
    return found?.id ?? "other"
  }
  if (resource.type !== OBJECT) return "other"
  return ranges.length > 0 && ranges.every((id) => terms.has(id)) ? "term" : "thing"
}

/** What a save stores for a value type: the OWL type and the range list (`classes` for a term or another thing). */
export function storedValue(id: ValueTypeId, classes: Ref[]): { type: string; range: Ref[] } | null {
  const valueType = VALUE_TYPES.find((v) => v.id === id)
  if (!valueType) return null
  return { type: valueType.type, range: valueType.range ? [{ uri: valueType.range }] : classes }
}
