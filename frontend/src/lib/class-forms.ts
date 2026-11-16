import type { ProfileOut } from "@/api/app/types.gen"
import type { Binding } from "@/components/vocabulary-picker/types"
import type { ProfileField, ProfileGroup } from "@/lib/profile-draft"

/** One class form of a profile (ADR-0028 § 3, domain model § Profiles and records): the fields of one class. */
export type ClassForm = {
  class: string
  word: string
  identifier_field?: string | null
  fields: ProfileField[]
  groups: ProfileGroup[]
  vocabulary_defaults?: { term_class: string; bindings: Binding[] }[]
}

type Forms = Pick<ProfileOut, "class_forms" | "default_class">

/** The class form "New record" starts with; the designer edits only this one until WP-156. */
export function defaultForm(profile: Forms): ClassForm {
  const forms = profile.class_forms as unknown as ClassForm[]
  return forms.find((form) => form.class === profile.default_class) ?? forms[0]
}

/** The class forms with the fields and groups of the default class form replaced (body of a profile save). */
export function withDefaultForm(profile: Forms, fields: ProfileField[], groups: ProfileGroup[]) {
  const current = defaultForm(profile)
  const forms = profile.class_forms as unknown as ClassForm[]
  return {
    class_forms: forms.map((form) => (form === current ? { ...form, fields, groups } : form)),
    default_class: current.class,
  }
}
