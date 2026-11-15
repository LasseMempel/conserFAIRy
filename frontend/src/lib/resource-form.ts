import type { PropertyOut } from "@/api/app/types.gen"
import type { ApiProblem } from "@/lib/api-errors"

/**
 * The edit form of a concept, class or property, generated from the property registry (ADR-0012, ADR-0016): every stored,
 * non-derived property is a field; nothing here names a property except the code, which the server sets (ADR-0020).
 */
export type FormField = Pick<PropertyOut, "name" | "iri" | "group" | "kind" | "lang" | "multi">
export type Ref = { ref?: string; uri?: string }
export type Agent = { name: string; orcid?: string }
export type FormValues = Record<string, unknown>

/** Kept as stored and never shown as an input: the code is minted by the server and fixed afterwards. */
const FIXED = new Set(["notation"])
/** The label of a type (`prefLabel`/`label`) is one line; other language texts get a text area. */
const LABELS = new Set(["prefLabel", "label"])

export function formFields(properties: PropertyOut[]): FormField[] {
  return properties.filter((p) => !p.derived && !FIXED.has(p.name))
}

export function isMultiline(field: FormField): boolean {
  return field.lang && !LABELS.has(field.name)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** A value in the shape the input of its field edits: lists stay lists, singles become single values, missing ones empty. */
function editable(field: FormField, value: unknown): unknown {
  if (field.lang) return isRecord(value) ? structuredClone(value) : {}
  if (field.multi)
    return Array.isArray(value) ? structuredClone(value) : value === undefined || value === null ? [] : [value]
  if (field.kind === "ref" || field.kind === "agent") return isRecord(value) ? { ...value } : null
  return typeof value === "string" ? value : ""
}

/** Form values of a resource's stored data; `rest` keeps the stored keys the form does not show, so a save sends them back. */
export function fromData(
  fields: FormField[],
  data: Record<string, unknown>
): { values: FormValues; rest: Record<string, unknown> } {
  const names = new Set(fields.map((f) => f.name))
  const values = Object.fromEntries(fields.map((f) => [f.name, editable(f, data[f.name])]))
  const rest = Object.fromEntries(Object.entries(data).filter(([key]) => !names.has(key)))
  return { values, rest }
}

function cleanText(value: unknown): string | undefined {
  const text = typeof value === "string" ? value.trim() : ""
  return text || undefined
}

function cleanItem(field: FormField, item: unknown): unknown {
  if (field.kind === "ref") {
    if (!isRecord(item)) return undefined
    const ref = cleanText(item.ref)
    const uri = cleanText(item.uri)
    return ref ? { ref } : uri ? { uri } : undefined
  }
  if (field.kind === "agent") {
    if (!isRecord(item)) return undefined
    const name = cleanText(item.name)
    const orcid = cleanText(item.orcid)
    return name || orcid ? { name: name ?? "", ...(orcid ? { orcid } : {}) } : undefined
  }
  return cleanText(item)
}

function cleanLang(field: FormField, value: unknown): Record<string, unknown> | undefined {
  if (!isRecord(value)) return undefined
  const entries = Object.entries(value).flatMap(([lang, text]) => {
    const kept = field.multi
      ? (Array.isArray(text) ? text : []).map(cleanText).filter((t) => t !== undefined)
      : cleanText(text)
    return kept === undefined || (Array.isArray(kept) && kept.length === 0) ? [] : [[lang, kept] as const]
  })
  return entries.length ? Object.fromEntries(entries) : undefined
}

function cleanValue(field: FormField, value: unknown): unknown {
  if (field.lang) return cleanLang(field, value)
  if (field.multi) {
    const items = (Array.isArray(value) ? value : [])
      .map((item) => cleanItem(field, item))
      .filter((item) => item !== undefined)
    return items.length ? items : undefined
  }
  return cleanItem(field, value)
}

/** The data a save sends: the kept keys plus every filled field; empty texts, list entries and languages are dropped. */
export function toData(
  fields: FormField[],
  values: FormValues,
  rest: Record<string, unknown> = {}
): Record<string, unknown> {
  const data: Record<string, unknown> = { ...rest }
  for (const field of fields) {
    const value = cleanValue(field, values[field.name])
    if (value !== undefined) data[field.name] = value
  }
  return data
}

/** Values of a new entry; `parent` fills the hierarchy field (`broader`, `subClassOf`, `subPropertyOf`). */
export function newValues(fields: FormField[], hierarchy: string | undefined, parent: string | null): FormValues {
  const { values } = fromData(fields, {})
  const field = fields.find((f) => f.name === hierarchy)
  if (field && parent) values[field.name] = field.multi ? [{ ref: parent }] : { ref: parent }
  return values
}

/** A hierarchy error (`resource.hierarchy`, e.g. a cycle) belongs to the parent field: its lines are shown at that input. */
export function placeHierarchyError(problem: ApiProblem, error: unknown, hierarchy: string | undefined): ApiProblem {
  const code = isRecord(error) ? error.code : undefined
  if (code !== "resource.hierarchy" || !hierarchy || problem.details.length === 0) return problem
  return {
    ...problem,
    message: null,
    details: [],
    fields: { ...problem.fields, [hierarchy]: problem.details.join(" ") },
  }
}
