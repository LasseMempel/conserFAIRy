import type { PropertyCandidateOut } from "@/api/app/types.gen"
import type { Widget } from "@/components/record-form/schema"
import type { Binding } from "@/components/vocabulary-picker/types"
import type { LangMap } from "@/lib/lang"

/** One field of a profile as the API returns it (domain model § Profiles and records, field config). */
export type ProfileStep = { property: string; inverse?: boolean; class?: string }
export type ProfileOption = { value: string; label?: LangMap }
export type Obligation = "mandatory" | "conditional" | "recommended" | "optional"
export type ProfileField = {
  path: ProfileStep[]
  label?: LangMap
  description?: LangMap
  obligation: Obligation
  repeat_at?: number | null
  value_kind: "text" | "number" | "date" | "uri" | "text_or_uri" | "concept" | "entity"
  datatype?: string
  widget: Widget
  options?: ProfileOption[]
  nesting?: "inline" | "list" | "reference"
  target_class?: string
  order: number
  group?: string | null
  bindings?: Binding[]
}
export type ProfileGroup = { id: string; label: LangMap; order: number }

const BOOLEAN = "http://www.w3.org/2001/XMLSchema#boolean"
/** Default widget per value kind (backend `DEFAULT_WIDGET`). */
const DEFAULT_WIDGET: Record<ProfileField["value_kind"], Widget> = {
  text: "text",
  number: "number",
  date: "date",
  uri: "text",
  text_or_uri: "text",
  concept: "picker",
  entity: "details",
}
/** How a property becomes a field (WP-094 D2): a value, a section with its own fields, or a term from a vocabulary. */
export type AddChoice = "value" | "section" | "term"

/** Stable key of a field: its path (one field per path). */
export function fieldKey(field: Pick<ProfileField, "path">): string {
  return JSON.stringify(field.path.map((s) => [s.property, Boolean(s.inverse), s.class ?? null]))
}

function isPrefix(outer: ProfileStep[], inner: ProfileStep[]): boolean {
  return outer.length < inner.length && fieldKey({ path: inner.slice(0, outer.length) }) === fieldKey({ path: outer })
}

export function isSection(field: ProfileField): boolean {
  return field.value_kind === "entity" && field.nesting === "inline"
}

/** Widgets the editor may offer for a field: the backend table filtered by the same rules as `widget_problem`. */
export function fittingWidgets(field: ProfileField, widgets: Record<string, string[]>): Widget[] {
  return ((widgets[field.value_kind] ?? [field.widget]) as Widget[]).filter(
    (w) => (w !== "select" || Boolean(field.options?.length)) && (w !== "checkbox" || field.datatype === BOOLEAN)
  )
}

/**
 * The working copy of a profile in the form designer (WP-022): fields and groups, changed only through these methods, each
 * returning a new draft. Sections are inline entity fields; a field belongs to the section with the longest path prefix.
 */
export class ProfileDraft {
  readonly fields: ProfileField[]
  readonly groups: ProfileGroup[]

  constructor(fields: ProfileField[], groups: ProfileGroup[]) {
    this.fields = fields
    this.groups = groups
  }

  parentOf(field: ProfileField): ProfileField | null {
    let best: ProfileField | null = null
    for (const candidate of this.fields) {
      if (
        isSection(candidate) &&
        isPrefix(candidate.path, field.path) &&
        (!best || candidate.path.length > best.path.length)
      )
        best = candidate
    }
    return best
  }

  /** Fields directly inside `section` (null = the top level), by order. */
  childrenOf(section: ProfileField | null): ProfileField[] {
    const key = section ? fieldKey(section) : null
    return this.fields
      .filter((f) => {
        const parent = this.parentOf(f)
        return (parent ? fieldKey(parent) : null) === key
      })
      .sort((a, b) => a.order - b.order)
  }

  /** Top-level fields by group in group order; fields without a known group come last (id ""). Empty groups only with `withEmpty`. */
  topLevelByGroup(withEmpty = false): { group: ProfileGroup | null; fields: ProfileField[] }[] {
    const top = this.childrenOf(null)
    const known = [...this.groups].sort((a, b) => a.order - b.order)
    const result = known.map((group) => ({ group, fields: top.filter((f) => f.group === group.id) }))
    const rest = top.filter((f) => !known.some((g) => g.id === f.group))
    const shown = [
      ...result.filter((r) => withEmpty || r.fields.length),
      ...(rest.length ? [{ group: null, fields: rest }] : []),
    ]
    // An empty form still offers one section to add the first field to (WP-112).
    return withEmpty && !shown.length ? [{ group: null, fields: [] }] : shown
  }

  /** The path of a new field on `property` inside `section` (null = top level); a section step names the class of its value. */
  static pathFor(section: ProfileField | null, property: PropertyCandidateOut, choice: AddChoice): ProfileStep[] {
    const range = ProfileDraft.firstRange(property)
    const step: ProfileStep =
      choice === "section" && range ? { property: property.uri, class: range } : { property: property.uri }
    return [...(section?.path ?? []), step]
  }

  /** The class a new section on `property` documents: the first of its value classes, until the designer chooses (WP-136). */
  static firstRange(property: PropertyCandidateOut): string | undefined {
    return property.ranges[0]?.uri
  }

  /** Whether a field directly inside `section` already uses the property (any class). */
  uses(section: ProfileField | null, uri: string): boolean {
    const depth = section?.path.length ?? 0
    return this.childrenOf(section).some((f) => f.path[depth]?.property === uri)
  }

  /**
   * Adds a field on `property` at the end of `section` (null = the top level, in `group`), WP-094: a value field with the suggested
   * value kind, a section (inline part of the property's range class) or a vocabulary term field. An existing path changes nothing.
   */
  addField(
    section: ProfileField | null,
    property: PropertyCandidateOut,
    choice: AddChoice,
    group: string | null = null
  ): ProfileDraft {
    const path = ProfileDraft.pathFor(section, property, choice)
    const range = ProfileDraft.firstRange(property)
    if (this.find(fieldKey({ path })) || (choice === "section" && !range)) return this
    const kind: ProfileField["value_kind"] =
      choice === "section" ? "entity" : choice === "term" ? "concept" : (property.value_kind ?? "text")
    const field: ProfileField = {
      path,
      label: property.label,
      obligation: "optional",
      value_kind: kind,
      widget: DEFAULT_WIDGET[kind],
      order: Math.max(0, ...this.fields.map((f) => f.order)) + 10,
      ...(choice === "value" && property.datatype ? { datatype: property.datatype } : {}),
      ...(choice === "section" ? { nesting: "inline" as const, target_class: range! } : {}),
      ...(choice === "term" ? { bindings: [] } : {}),
      ...(section ? {} : { group }),
    }
    return new ProfileDraft([...this.fields, field], this.groups)
  }

  find(key: string): ProfileField | undefined {
    return this.fields.find((f) => fieldKey(f) === key)
  }

  update(key: string, patch: Partial<ProfileField>): ProfileDraft {
    return new ProfileDraft(
      this.fields.map((f) => (fieldKey(f) === key ? { ...f, ...patch } : f)),
      this.groups
    )
  }

  /** Removes the field; a section takes all fields inside it along. */
  remove(key: string): ProfileDraft {
    const field = this.find(key)
    if (!field) return this
    return new ProfileDraft(
      this.fields.filter((f) => fieldKey(f) !== key && !isPrefix(field.path, f.path)),
      this.groups
    )
  }

  /** Swaps the field with its neighbour among its siblings (same section; at the top level the same group). */
  move(key: string, direction: -1 | 1): ProfileDraft {
    const field = this.find(key)
    if (!field) return this
    const parent = this.parentOf(field)
    const siblings = this.childrenOf(parent).filter((f) => parent || (f.group ?? null) === (field.group ?? null))
    const index = siblings.findIndex((f) => fieldKey(f) === key)
    const other = siblings[index + direction]
    if (!other) return this
    const orders = siblings.map((f) => f.order).sort((a, b) => a - b)
    const reordered = [...siblings]
    reordered[index] = other
    reordered[index + direction] = field
    const unique =
      new Set(orders).size === orders.length ? orders : Array.from({ length: orders.length }, (_, i) => orders[0] + i)
    const next = new Map(reordered.map((f, i) => [fieldKey(f), unique[i]]))
    return new ProfileDraft(
      this.fields.map((f) => (next.has(fieldKey(f)) ? { ...f, order: next.get(fieldKey(f))! } : f)),
      this.groups
    )
  }

  isGroupUsed(id: string): boolean {
    return this.fields.some((f) => f.group === id)
  }

  setGroups(groups: ProfileGroup[]): ProfileDraft {
    return new ProfileDraft(
      this.fields,
      groups.map((g, i) => ({ ...g, order: i + 1 }))
    )
  }
}
