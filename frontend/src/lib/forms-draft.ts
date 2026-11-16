import type { ProfileOut } from "@/api/app/types.gen"
import type { ClassForm } from "@/lib/class-forms"
import type { LangMap } from "@/lib/lang"
import { fieldKey, type FieldPick, ProfileDraft, type ProfileField, type ProfileStep } from "@/lib/profile-draft"
import { recordKeyPaths } from "@/lib/record-keys"

/** How a relation between class forms is filled (ADR-0028 § 3): part of, linked list, pick existing. */
export type Mode = NonNullable<ProfileField["nesting"]>
export const MODES: Mode[] = ["inline", "list", "reference"]

const WORD_MAX = 40
const RESERVED = new Set(["new"])

/** A class label without a leading code such as `E22 ` (backend `without_code`, ADR-0023). */
export function withoutCode(label: string): string {
  return label.trim().replace(/^[A-Za-z]{1,3}\d+[a-z]?[\s_.]+/, "")
}

function slug(text: string): string {
  return withoutCode(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, WORD_MAX)
    .replace(/-+$/, "")
}

/** The default word of a new class form (backend `word_for` + `free_word`, Q117): from the label, `-2`, `-3` … while taken. */
export function freeWord(label: string, classUri: string, taken: Set<string>): string {
  const local =
    classUri
      .replace(/[/#]+$/, "")
      .split(/[/#]/)
      .pop() ?? ""
  const word = slug(label) || slug(local) || "class"
  let candidate = word
  for (let n = 2; taken.has(candidate) || RESERVED.has(candidate); n++) {
    const suffix = `-${n}`
    candidate = word.slice(0, WORD_MAX - suffix.length).replace(/-+$/, "") + suffix
  }
  return candidate
}

/** What the settings panel of a class form changes (WP-158): its word, identifier field and default vocabularies. */
export type FormSettings = Partial<Pick<ClassForm, "word" | "identifier_field" | "vocabulary_defaults">>
/** A field the identifier of new records may come from, with its record key path (`identifier_field`). */
export type IdentifierOption = { field: ProfileField; key: string; identifying: boolean }

const BOOLEAN = "http://www.w3.org/2001/XMLSchema#boolean"
const repeatsAt = (outer: ProfileField, inner: ProfileField) =>
  outer.repeat_at != null &&
  outer.path.length <= inner.path.length &&
  fieldKey({ path: inner.path.slice(0, outer.path.length) }) === fieldKey(outer)

/** The path of a linked list's back reference in the child: the list's steps reversed, each the other way round (D3). */
function backPath(path: ProfileStep[]): ProfileStep[] {
  return [...path]
    .reverse()
    .map((s) => (s.inverse ? { property: s.property } : { property: s.property, inverse: true }))
}

/**
 * The class forms of a profile while the designer edits them (WP-156): changed only through these methods, each returning a new
 * copy. Default class form first; a linked list keeps its back reference in the child class form (D3).
 */
export class FormsDraft {
  readonly forms: ClassForm[]
  readonly defaultClass: string

  constructor(forms: ClassForm[], defaultClass: string) {
    this.forms = [...forms].sort((a, b) => Number(b.class === defaultClass) - Number(a.class === defaultClass))
    this.defaultClass = defaultClass
  }

  static of(profile: Pick<ProfileOut, "class_forms" | "default_class">): FormsDraft {
    const forms = profile.class_forms as unknown as ClassForm[]
    return new FormsDraft(forms, profile.default_class ?? forms[0].class)
  }

  form(cls: string): ClassForm | undefined {
    return this.forms.find((form) => form.class === cls)
  }

  draftOf(cls: string): ProfileDraft {
    const form = this.form(cls)
    return new ProfileDraft(form?.fields ?? [], form?.groups ?? [])
  }

  withDraft(cls: string, draft: ProfileDraft): FormsDraft {
    return new FormsDraft(
      this.forms.map((form) =>
        form.class === cls
          ? { ...form, fields: draft.fields, groups: draft.groups, ...FormsDraft.keptIdentifier(form, draft.fields) }
          : form
      ),
      this.defaultClass
    )
  }

  /** The identifier field after the fields changed: the same field under its new record key, none once it is gone (WP-158). */
  private static keptIdentifier(form: ClassForm, fields: ProfileField[]): Pick<ClassForm, "identifier_field"> {
    if (!form.identifier_field) return {}
    const before = [...recordKeyPaths(form.fields)].find(([, key]) => key === form.identifier_field)?.[0]
    const after = before && [...recordKeyPaths(fields)].find(([f]) => fieldKey(f) === fieldKey(before))?.[1]
    return { identifier_field: after ?? null }
  }

  /** Changes the settings of class form `cls` (WP-158). */
  withSettings(cls: string, patch: FormSettings): FormsDraft {
    return new FormsDraft(
      this.forms.map((form) => (form.class === cls ? { ...form, ...patch } : form)),
      this.defaultClass
    )
  }

  /** The term classes the term fields of class form `cls` use, in field order (one default vocabulary each, ADR-0029 § 4). */
  termClasses(cls: string): string[] {
    const fields = [...(this.form(cls)?.fields ?? [])].sort((a, b) => a.order - b.order)
    return [...new Set(fields.flatMap((f) => (f.value_kind === "concept" && f.target_class ? [f.target_class] : [])))]
  }

  /**
   * The fields new records of `cls` may take their identifier from (WP-158 D2): single text fields, those whose first step is an
   * identifying property (`identifying`, from the candidates' `role`) first.
   */
  identifierOptions(cls: string, identifying: Set<string>): IdentifierOption[] {
    const fields = this.form(cls)?.fields ?? []
    const keys = recordKeyPaths(fields)
    return fields
      .filter((f) => f.value_kind === "text" && f.datatype !== BOOLEAN && keys.has(f))
      .filter((f) => !fields.some((outer) => repeatsAt(outer, f)))
      .map((f) => ({
        field: f,
        key: keys.get(f)!,
        identifying: !f.path[0].inverse && identifying.has(f.path[0].property),
      }))
      .sort((a, b) => Number(b.identifying) - Number(a.identifying) || a.field.order - b.field.order)
  }

  /** Adds a class form for `cls` (nothing if it has one), its word from the class label, with the picked fields (WP-136). */
  addForm(cls: string, label: string, picks: FieldPick[] = []): FormsDraft {
    if (this.form(cls)) return this
    const word = freeWord(label, cls, new Set(this.forms.map((form) => form.word)))
    const next = new FormsDraft([...this.forms, { class: cls, word, fields: [], groups: [] }], this.defaultClass)
    return next.addFields(cls, picks)
  }

  /** Adds the picked fields at the top level of class form `cls`, in order. */
  addFields(cls: string, picks: FieldPick[]): FormsDraft {
    if (!picks.length || !this.form(cls)) return this
    return this.withDraft(cls, this.draftOf(cls).addFields(null, picks))
  }

  /** Whether `field` of `cls` may become a linked list: a top-level relation (the back reference is one step). */
  static canList(field: ProfileField): boolean {
    return field.value_kind === "entity" && field.path.length === 1
  }

  /**
   * Sets the mode of relation `key` of class form `cls`. A linked list adds the class form of its target if missing (`childLabel`)
   * and the back reference to `cls` there (`backLabel`); leaving a linked list removes that back reference again.
   */
  setMode(cls: string, key: string, mode: Mode, labels: { child: string; back: LangMap }): FormsDraft {
    const field = this.draftOf(cls).find(key)
    if (!field || field.value_kind !== "entity" || field.nesting === mode) return this
    if (mode === "list" && !FormsDraft.canList(field)) return this
    const patch: Partial<ProfileField> = { nesting: mode }
    if (mode === "list" && field.repeat_at == null) patch.repeat_at = field.path.length - 1
    let next = this.withDraft(cls, this.draftOf(cls).update(key, patch))
    if (field.nesting === "list") next = next.withoutBackReference(cls, field)
    if (mode === "list")
      next = next.addForm(field.target_class!, labels.child).withBackReference(cls, field, labels.back)
    return next
  }

  private withBackReference(cls: string, list: ProfileField, label: LangMap): FormsDraft {
    const child = list.target_class!
    const draft = this.draftOf(child)
    const path = backPath(list.path)
    const back = {
      value_kind: "entity" as const,
      widget: "details" as const,
      nesting: "reference" as const,
      target_class: cls,
    }
    const existing = draft.find(fieldKey({ path }))
    if (existing) return this.withDraft(child, draft.update(fieldKey(existing), back))
    const field: ProfileField = {
      path,
      label,
      obligation: "optional",
      order: Math.max(0, ...draft.fields.map((f) => f.order)) + 10,
      group: null,
      ...back,
    }
    return this.withDraft(child, new ProfileDraft([...draft.fields, field], draft.groups))
  }

  private withoutBackReference(cls: string, list: ProfileField): FormsDraft {
    const child = list.target_class!
    const draft = this.draftOf(child)
    const back = draft.find(fieldKey({ path: backPath(list.path) }))
    if (!back || back.nesting !== "reference" || back.target_class !== cls) return this
    return this.withDraft(child, draft.remove(fieldKey(back)))
  }

  /** Body of a profile save (with the base revision, ADR-0024). */
  body(): { class_forms: ClassForm[]; default_class: string } {
    return { class_forms: this.forms, default_class: this.defaultClass }
  }
}
