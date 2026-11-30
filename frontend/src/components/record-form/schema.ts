/**
 * The schema subset `ProfileSchemaBuilder` (backend core/services/profile_schema.py) emits, and the record data helpers the
 * renderer works with. Record keys can contain `.`, `/` or `@` (full-IRI fallback keys), so paths are key arrays, never dot names.
 */
export type Json = unknown
export type JsonObject = Record<string, unknown>
export type Path = (string | number)[]
export type LangMap = Record<string, string>

export type Schema = {
  type?: string
  properties?: Record<string, Schema>
  items?: Schema
  $ref?: string
  $defs?: Record<string, Schema>
  oneOf?: Schema[]
  required?: string[]
  format?: string
}

export type Obligation = "mandatory" | "conditional" | "recommended" | "optional"
export type Widget = "text" | "textarea" | "number" | "date" | "checkbox" | "select" | "picker" | "details"

/** One node of the UI schema: field settings (absent on intermediate steps), child order and children, `items` when repeating. */
export type Ui = {
  "ui:order"?: string[]
  "ui:title"?: LangMap
  "ui:description"?: LangMap
  "ui:widget"?: Widget
  "ui:obligation"?: Obligation
  "ui:group"?: string
  "ui:options"?: { value: string; label?: LangMap }[]
  "ui:bindings"?: {
    source?: number | null
    scheme: string
    roots?: string[]
    select?: "leaf" | "any"
    allow_manual?: boolean
  }[]
  "ui:targetClass"?: string
  /** An entity field: a part filled inside this record, or a link to records of a class with its own page (WP-227). */
  "ui:relation"?: "part" | "records"
  "ui:step"?: boolean
  items?: Ui
  [key: string]: unknown
}

/** A linked list of the class form (WP-156): `key` as in `RecordOut.linked`, `back` the key path of the child's back reference. */
export type UiList = {
  key: string
  "ui:title"?: LangMap
  "ui:obligation"?: Obligation
  "ui:targetClass": string
  back: string
}

export type RootUi = Ui & { "ui:groups"?: { id: string; label: LangMap; order: number }[]; "ui:lists"?: UiList[] }

/** The value kind of a `$ref` to the generator's `$defs`. */
export function refKind(schema: Schema): "concept" | "reference" | null {
  if (schema.$ref === "#/$defs/concept") return "concept"
  if (schema.$ref === "#/$defs/reference") return "reference"
  return null
}

export function children(ui: Ui): string[] {
  return ui["ui:order"] ?? []
}

export function childUi(ui: Ui, key: string): Ui {
  return (ui[key] as Ui | undefined) ?? {}
}

/** JSON pointer of a path, escaped as ajv and the backend write it (`~0`, `~1`). */
export function pointer(path: Path): string {
  return path.map((part) => "/" + String(part).replaceAll("~", "~0").replaceAll("/", "~1")).join("")
}

export function getAt(data: Json, path: Path): Json {
  let value = data
  for (const part of path) {
    if (value === null || typeof value !== "object") return undefined
    value = (value as Record<string | number, unknown>)[part]
  }
  return value
}

/** A copy of `data` with `value` at `path`; missing containers are created (arrays for numeric parts). */
export function setAt(data: Json, path: Path, value: Json): Json {
  if (!path.length) return value
  const [head, ...rest] = path
  const container = Array.isArray(data)
    ? [...data]
    : data && typeof data === "object"
      ? { ...(data as JsonObject) }
      : typeof head === "number"
        ? []
        : {}
  const next = setAt((container as Record<string | number, unknown>)[head], rest, value)
  ;(container as Record<string | number, unknown>)[head] = next
  return container
}

export function isEmpty(value: Json): boolean {
  if (value === undefined || value === null || value === "") return true
  if (Array.isArray(value)) return value.every(isEmpty)
  if (typeof value === "object") return Object.values(value as JsonObject).every(isEmpty)
  return false
}

/** The data to save and validate: no undefined/empty values, no empty objects or lists (empty rows the user added stay in the form). */
export function compact(value: Json): Json {
  if (Array.isArray(value)) {
    const items = value.map(compact).filter((item) => !isEmpty(item))
    return items.length ? items : undefined
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as JsonObject)
      .map(([k, v]) => [k, compact(v)] as const)
      .filter(([, v]) => !isEmpty(v))
    return entries.length ? Object.fromEntries(entries) : undefined
  }
  return value === "" ? undefined : value
}

export function langText(map: LangMap | undefined, lang: string): string {
  if (!map) return ""
  return map[lang] ?? map.en ?? map.de ?? Object.values(map)[0] ?? ""
}

/** Schema and UI node at `path` (for the drill-down view); an array item keeps the title and relation of its list. */
export function nodeAt(schema: Schema, ui: Ui, path: Path): { schema: Schema; ui: Ui } {
  let node = { schema, ui }
  for (const part of path) {
    node =
      typeof part === "number"
        ? {
            schema: node.schema.items ?? {},
            ui: { ...(node.ui.items ?? {}), "ui:title": node.ui["ui:title"], "ui:relation": node.ui["ui:relation"] },
          }
        : { schema: node.schema.properties?.[part] ?? {}, ui: childUi(node.ui, part) }
  }
  return node
}
