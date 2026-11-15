import type { ListResourcesData, PropertyOut } from "@/api/app/types.gen"
import { formFields, type FormField } from "@/lib/resource-form"

/** The concept table's view (WP-032, ADR-0012): columns, order, filters and compare language, kept per project in this browser only (D2). */
export type Status = "active" | "deprecated"
export type TableView = {
  /** Shown columns after the fixed term column, in order; `null` = the registry's defaults. */
  columns: string[] | null
  /** WP-117 `sort`: a column name, `-` prefix for Z–A. */
  sort: string | null
  /** WP-117 `missing`: only entries without a value in this column. */
  missing: string | null
  status: Status | null
  /** WP-117 `under`: the code of the branch whose descendants are listed. */
  under: string | null
  /** Second language shown next to every language-text column. */
  compare: string | null
}

export const DEFAULT_VIEW: TableView = {
  columns: null,
  sort: null,
  missing: null,
  status: null,
  under: null,
  compare: null,
}

/** Not a registry property: the status column (filtered in the toolbar, not sortable). */
export const STATUS_COLUMN = "status"
/** The term column is fixed (first, carries the code, opens the entry). */
export const TERM = "prefLabel"
/** Shown under the term (ADR-0023); sorted by the API's `code`. */
const NOTATION = "notation"
/** Derived properties the table can show itself (from the tree); the API neither sorts nor filters them. */
const SHOWN_DERIVED = new Set(["narrower"])

const VERSION = 1
const key = (slug: string) => `conserfairy:table:${slug}`

/** What a column offers: WP-117 refuses sort and `missing` on derived properties (422), the code sorts as `code`. */
export function columnAbilities(name: string, properties: PropertyOut[]): { sort: string | null; missing: boolean } {
  if (name === NOTATION) return { sort: "code", missing: false }
  const property = properties.find((p) => p.name === name)
  if (!property || property.derived) return { sort: null, missing: false }
  return { sort: name, missing: true }
}

/** The columns the picker offers: every stored registry property plus the derived ones the table shows, then status. */
export function pickableColumns(properties: PropertyOut[]): PropertyOut[] {
  return properties.filter((p) => p.name !== TERM && (!p.derived || SHOWN_DERIVED.has(p.name)))
}

/** The shown columns: the stored choice without names the registry no longer knows, else the registry defaults and status. */
export function shownColumns(view: TableView, properties: PropertyOut[]): string[] {
  const known = new Set([...pickableColumns(properties).map((p) => p.name), STATUS_COLUMN])
  if (view.columns) return view.columns.filter((name) => known.has(name))
  return [
    ...pickableColumns(properties)
      .filter((p) => p.visible && p.name !== NOTATION)
      .map((p) => p.name),
    STATUS_COLUMN,
  ]
}

/** The width a cell of this column may take: language texts get more room and are cut at one line. */
export function cellClass(property?: PropertyOut): string {
  return property?.lang ? "max-w-md truncate" : "max-w-xs"
}

/** The field an editor changes in this column's cells (WP-123); derived columns (narrower), the code and the status have none. */
export function editableField(name: string, properties: PropertyOut[]): FormField | undefined {
  return formFields(properties).find((field) => field.name === name)
}

/** Edited in the cell itself: one text (in the column's language) or one plain value; references and lists get a popover. */
export function isInline(field: FormField): boolean {
  return !field.multi && (field.lang || field.kind === "literal" || field.kind === "uri")
}

type ListQuery = NonNullable<ListResourcesData["query"]>

/** The view as WP-117 query parameters; `lang` orders language texts. */
export function toQuery(
  view: TableView,
  lang: string
): Pick<ListQuery, "sort" | "lang" | "missing" | "status" | "under"> {
  return {
    sort: view.sort ?? undefined,
    lang,
    missing: view.missing ?? undefined,
    status: view.status ?? undefined,
    under: view.under ?? undefined,
  }
}

const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200
const textOrNull = (value: unknown) => (isText(value) ? value : null)

/** A stored view of this version, else `null` (older or unknown shapes fall back to the default view). */
export function parseView(raw: string | null): TableView | null {
  if (!raw) return null
  let stored: unknown
  try {
    stored = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof stored !== "object" || stored === null || (stored as { v?: unknown }).v !== VERSION) return null
  const s = stored as Record<string, unknown>
  const columns = Array.isArray(s.columns) && s.columns.every(isText) ? (s.columns as string[]) : null
  const status = s.status === "active" || s.status === "deprecated" ? s.status : null
  return {
    columns,
    sort: textOrNull(s.sort),
    missing: textOrNull(s.missing),
    status,
    under: textOrNull(s.under),
    compare: textOrNull(s.compare),
  }
}

export function readTableView(slug: string): TableView {
  try {
    return parseView(window.localStorage.getItem(key(slug))) ?? DEFAULT_VIEW
  } catch {
    return DEFAULT_VIEW
  }
}

export function writeTableView(slug: string, view: TableView): void {
  try {
    window.localStorage.setItem(key(slug), JSON.stringify({ v: VERSION, ...view }))
  } catch {
    // Private mode or blocked storage: the view just is not remembered.
  }
}
