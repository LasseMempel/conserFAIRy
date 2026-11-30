import type { ProfileOut } from "@/api/app/types.gen"
import type { ClassForm } from "@/lib/class-forms"
import type { LangMap } from "@/lib/lang"
import {
  fieldKey,
  type FieldPick,
  ProfileDraft,
  type ProfileField,
  type ProfileStep,
  relationOf,
} from "@/lib/profile-draft"

/** A class label without a leading code such as `E22 ` (backend `without_code`, ADR-0023). */
export function withoutCode(label: string): string {
  return label.trim().replace(/^[A-Za-z]{1,3}\d+[a-z]?[\s_.]+/, "")
}

/** What the settings panel of a class form changes (WP-158): its default vocabularies. */
export type FormSettings = Partial<Pick<ClassForm, "vocabulary_defaults">>

/** The path of a linked list's back reference in the child: the list's steps reversed, each the other way round (D3). */
function backPath(path: ProfileStep[]): ProfileStep[] {
  return [...path]
    .reverse()
    .map((s) => (s.inverse ? { property: s.property } : { property: s.property, inverse: true }))
}

/**
 * The class forms of a profile while the designer edits them (WP-156): changed only through these methods, each returning a new
 * copy. Pages in stored order (the order they were added, WP-172 D2), none comes first; whether a relation is a part or links
 * records follows from the pages (WP-227), a link read back from its target needs the forward field there (D3 of WP-148).
 */
export class FormsDraft {
  readonly forms: ClassForm[]

  constructor(forms: ClassForm[]) {
    this.forms = forms
  }

  static of(profile: Pick<ProfileOut, "class_forms">): FormsDraft {
    return new FormsDraft(profile.class_forms as unknown as ClassForm[])
  }

  /** The class of the first page in page order (where the designer opens). */
  get firstClass(): string {
    return this.forms[0].class
  }

  form(cls: string): ClassForm | undefined {
    return this.forms.find((form) => form.class === cls)
  }

  draftOf(cls: string): ProfileDraft {
    const form = this.form(cls)
    return new ProfileDraft(form?.fields ?? [], form?.groups ?? [], this.pages)
  }

  withDraft(cls: string, draft: ProfileDraft): FormsDraft {
    return new FormsDraft(
      this.forms.map((form) => (form.class === cls ? { ...form, fields: draft.fields, groups: draft.groups } : form))
    )
  }

  /** Changes the settings of class form `cls` (WP-158). */
  withSettings(cls: string, patch: FormSettings): FormsDraft {
    return new FormsDraft(this.forms.map((form) => (form.class === cls ? { ...form, ...patch } : form)))
  }

  /** The term classes the term fields of class form `cls` use, in field order (one default vocabulary each, ADR-0029 § 4). */
  termClasses(cls: string): string[] {
    const fields = [...(this.form(cls)?.fields ?? [])].sort((a, b) => a.order - b.order)
    return [...new Set(fields.flatMap((f) => (f.value_kind === "concept" && f.target_class ? [f.target_class] : [])))]
  }

  /**
   * Adds a class form for `cls` (nothing if it has one; named by its class, ADR-0031 § 3), with the picked fields (WP-136). Where
   * `cls` was a part, it becomes a relation to its records and the fields inside move to the new page, each once (WP-227 D2).
   */
  addForm(cls: string, picks: FieldPick[] = []): FormsDraft {
    if (this.form(cls)) return this
    const next = new FormsDraft([...this.forms, { class: cls, fields: [], groups: [] }])
    return next.adoptParts(cls).addFields(cls, picks)
  }

  /** Adds the picked fields at the top level of class form `cls`, in order. */
  addFields(cls: string, picks: FieldPick[]): FormsDraft {
    if (!picks.length || !this.form(cls)) return this
    return this.withDraft(cls, this.draftOf(cls).addFields(null, picks))
  }

  /** The classes with a page: they make a relation link records instead of a part (WP-227 D1). */
  get pages(): ReadonlySet<string> {
    return new Set(this.forms.map((form) => form.class))
  }

  /**
   * Every relation whose path runs backwards to a page reads its records back from the target page, which needs the forward field
   * (D3 of WP-148): adds the missing ones, labelled with the class they link to (`label`).
   */
  withBackReferences(label: (cls: string) => LangMap): FormsDraft {
    const pages = this.pages
    const links = this.forms.flatMap((form) =>
      form.fields.filter((f) => f.path.length === 1 && relationOf(f, pages) === "there").map((f) => ({ form, f }))
    )
    return links.reduce<FormsDraft>(
      (next, { form, f }) => next.withBackReference(form.class, f, label(form.class)),
      this
    )
  }

  private withBackReference(cls: string, list: ProfileField, label: LangMap): FormsDraft {
    const child = list.target_class!
    const draft = this.draftOf(child)
    const path = backPath(list.path)
    if (draft.find(fieldKey({ path }))) return this
    const field: ProfileField = {
      path,
      label,
      obligation: "optional",
      value_kind: "entity",
      widget: "details",
      target_class: cls,
      order: Math.max(0, ...draft.fields.map((f) => f.order)) + 10,
      group: null,
    }
    return this.withDraft(child, new ProfileDraft([...draft.fields, field], draft.groups, this.pages))
  }

  /** D2: every path through a part of class `cls` ends there now; what follows moves to the page of `cls`. */
  private adoptParts(cls: string): FormsDraft {
    const through = this.forms.flatMap((form) =>
      form.fields.flatMap((f) => {
        const at = f.path.findIndex((s, i) => i < f.path.length - 1 && s.class === cls)
        return at >= 0 ? [{ owner: form.class, f, at }] : []
      })
    )
    return through.reduce<FormsDraft>((next, { owner, f, at }) => next.moveInto(owner, f, at, cls), this)
  }

  private moveInto(owner: string, field: ProfileField, at: number, cls: string): FormsDraft {
    const relation = field.path.slice(0, at + 1)
    const owned = this.draftOf(owner)
    const kept = owned.fields.filter((f) => fieldKey(f) !== fieldKey(field))
    if (!owned.find(fieldKey({ path: relation })))
      kept.push({
        path: relation,
        obligation: "optional",
        value_kind: "entity",
        widget: "details",
        target_class: cls,
        order: field.order,
      })
    const page = this.draftOf(cls)
    const rest = field.path.slice(at + 1)
    const repeat = field.repeat_at != null && field.repeat_at > at ? field.repeat_at - at - 1 : null
    const moved: ProfileField = { ...field, path: rest, repeat_at: repeat, group: null }
    const added = page.find(fieldKey(moved)) ? page.fields : [...page.fields, moved]
    return this.withDraft(owner, new ProfileDraft(kept, owned.groups)).withDraft(
      cls,
      new ProfileDraft(added, page.groups)
    )
  }

  /** Body of a profile save (with the base revision, ADR-0024). */
  body(): { class_forms: ClassForm[] } {
    return { class_forms: this.forms }
  }
}
