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
/** A property picked for a new field (WP-136): how it is filled and, for a section, which of its value classes it documents. */
export type FieldPick = { property: PropertyCandidateOut; choice: AddChoice; range?: string }

/** Stable key of a field: its path (one field per path). */
export function fieldKey(field: Pick<ProfileField, "path">): string {
  return JSON.stringify(field.path.map((s) => [s.property, Boolean(s.inverse), s.class ?? null]))
}

function isPrefix(outer: ProfileStep[], inner: ProfileStep[]): boolean {
  return outer.length < inner.length && fieldKey({ path: inner.slice(0, outer.length) }) === fieldKey({ path: outer })
}

/**
 * What an entity field is (WP-227 D1), from the pages (the classes with a class form): a part filled inside the record when its
 * target has no page, else a link stored here (last step forward) or in the target records (last step inverse); null otherwise.
 */
export type Relation = "part" | "here" | "there"
export function relationOf(field: ProfileField, pages: ReadonlySet<string>): Relation | null {
  if (field.value_kind !== "entity") return null
  if (!field.target_class || !pages.has(field.target_class)) return "part"
  return field.path[field.path.length - 1].inverse ? "there" : "here"
}

export function isSection(field: ProfileField, pages: ReadonlySet<string>): boolean {
  return relationOf(field, pages) === "part"
}

const NO_PAGES: ReadonlySet<string> = new Set()

/** Widgets the editor may offer for a field: the backend table filtered by the same rules as `widget_problem`. */
export function fittingWidgets(field: ProfileField, widgets: Record<string, string[]>): Widget[] {
  return ((widgets[field.value_kind] ?? [field.widget]) as Widget[]).filter(
    (w) => (w !== "select" || Boolean(field.options?.length)) && (w !== "checkbox" || field.datatype === BOOLEAN)
  )
}

/**
 * The working copy of a profile in the form designer (WP-022): fields and groups, changed only through these methods, each
 * returning a new draft. Sections are entity fields whose class has no page (`pages`); a field belongs to the section with the
 * longest path prefix.
 */
export class ProfileDraft {
  readonly fields: ProfileField[]
  readonly groups: ProfileGroup[]
  readonly pages: ReadonlySet<string>

  constructor(fields: ProfileField[], groups: ProfileGroup[], pages: ReadonlySet<string> = NO_PAGES) {
    this.fields = fields
    this.groups = groups
    this.pages = pages
  }

  parentOf(field: ProfileField): ProfileField | null {
    let best: ProfileField | null = null
    for (const candidate of this.fields) {
      if (
        isSection(candidate, this.pages) &&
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

  /**
   * The path of a new field on `property` inside `section` (null = top level): a section step names the class of its value (`range`,
   * else the first value class); a reverse candidate is an inverse step (WP-136).
   */
  static pathFor(
    section: ProfileField | null,
    property: PropertyCandidateOut,
    choice: AddChoice,
    range = ProfileDraft.firstRange(property)
  ): ProfileStep[] {
    const step: ProfileStep = {
      property: property.uri,
      ...(property.reverse ? { inverse: true } : {}),
      ...(choice === "section" && range ? { class: range } : {}),
    }
    return [...(section?.path ?? []), step]
  }

  /** The class a new section on `property` documents unless the designer chooses another of its value classes. */
  static firstRange(property: PropertyCandidateOut): string | undefined {
    return property.ranges[0]?.uri
  }

  /** How a property is filled when ticked without asking (WP-136): a value; a relation with a term class as a term, else a section. */
  static defaultPick(property: PropertyCandidateOut): FieldPick {
    if (property.kind === "datatype") return { property, choice: "value" }
    const term = property.ranges.find((r) => r.term)
    if (term || !property.ranges.length) return { property, choice: "term", ...(term ? { range: term.uri } : {}) }
    return { property, choice: "section", range: ProfileDraft.firstRange(property) }
  }

  /**
   * The ways a relation can become a field (WP-136): a section per value class that is not a term class, and one term field (named
   * by its first term class; without one the relation may still hold terms, as before).
   */
  static relationPicks(property: PropertyCandidateOut): FieldPick[] {
    const sections = property.ranges.filter((r) => !r.term)
    const term = property.ranges.find((r) => r.term)
    return [
      ...sections.map((r) => ({ property, choice: "section" as const, range: r.uri })),
      { property, choice: "term" as const, ...(term ? { range: term.uri } : {}) },
    ]
  }

  /** The term class of a new term field (WP-158 D1): the picked value class if it is one, else the property's first term class. */
  static termClass(property: PropertyCandidateOut, range?: string): string | undefined {
    const terms = property.ranges.filter((r) => r.term)
    return (terms.find((r) => r.uri === range) ?? terms[0])?.uri
  }

  /** The field label of a new field: a reverse step is named by its reverse name where the data model gives one. */
  static labelFor(property: PropertyCandidateOut): LangMap {
    return property.reverse && Object.keys(property.reverse_label).length ? property.reverse_label : property.label
  }

  /** Whether a field directly inside `section` already uses the property (any class). */
  uses(section: ProfileField | null, uri: string): boolean {
    const depth = section?.path.length ?? 0
    return this.childrenOf(section).some((f) => f.path[depth]?.property === uri)
  }

  /**
   * Adds a field on `property` at the end of `section` (null = the top level, in `group`), WP-094: a value field with the suggested
   * value kind, a section (inline part of `range`, by default the first value class) or a vocabulary term field. An existing path
   * changes nothing.
   */
  addField(
    section: ProfileField | null,
    property: PropertyCandidateOut,
    choice: AddChoice,
    group: string | null = null,
    range = ProfileDraft.firstRange(property)
  ): ProfileDraft {
    const path = ProfileDraft.pathFor(section, property, choice, range)
    if (this.find(fieldKey({ path })) || (choice === "section" && !range)) return this
    const kind: ProfileField["value_kind"] =
      choice === "section" ? "entity" : choice === "term" ? "concept" : (property.value_kind ?? "text")
    const termClass = choice === "term" ? ProfileDraft.termClass(property, range) : undefined
    const field: ProfileField = {
      path,
      label: ProfileDraft.labelFor(property),
      obligation: "optional",
      value_kind: kind,
      widget: DEFAULT_WIDGET[kind],
      order: Math.max(0, ...this.fields.map((f) => f.order)) + 10,
      ...(choice === "value" && property.datatype ? { datatype: property.datatype } : {}),
      ...(choice === "section" ? { target_class: range! } : {}),
      ...(choice === "term" ? { bindings: [], ...(termClass ? { target_class: termClass } : {}) } : {}),
      ...(section ? {} : { group }),
    }
    return new ProfileDraft([...this.fields, field], this.groups, this.pages)
  }

  /** Adds the picked fields in order (WP-136); picks whose path exists already are skipped. */
  addFields(section: ProfileField | null, picks: FieldPick[], group: string | null = null): ProfileDraft {
    return picks.reduce<ProfileDraft>(
      (draft, pick) => draft.addField(section, pick.property, pick.choice, group, pick.range),
      this
    )
  }

  find(key: string): ProfileField | undefined {
    return this.fields.find((f) => fieldKey(f) === key)
  }

  update(key: string, patch: Partial<ProfileField>): ProfileDraft {
    return new ProfileDraft(
      this.fields.map((f) => (fieldKey(f) === key ? { ...f, ...patch } : f)),
      this.groups,
      this.pages
    )
  }

  /** Removes the field; a section takes all fields inside it along. */
  remove(key: string): ProfileDraft {
    const field = this.find(key)
    if (!field) return this
    return new ProfileDraft(
      this.fields.filter((f) => fieldKey(f) !== key && !isPrefix(field.path, f.path)),
      this.groups,
      this.pages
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
      this.groups,
      this.pages
    )
  }

  isGroupUsed(id: string): boolean {
    return this.fields.some((f) => f.group === id)
  }

  setGroups(groups: ProfileGroup[]): ProfileDraft {
    return new ProfileDraft(
      this.fields,
      groups.map((g, i) => ({ ...g, order: i + 1 })),
      this.pages
    )
  }
}
