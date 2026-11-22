import type { Binding } from "@/components/vocabulary-picker/types"
import type { ProfileField, ProfileGroup } from "@/lib/profile-draft"

/** One class form of a profile (ADR-0028 § 3, domain model § Profiles and records): the fields of one class. Edited through
 * `FormsDraft` (WP-156). */
export type ClassForm = {
  class: string
  fields: ProfileField[]
  groups: ProfileGroup[]
  vocabulary_defaults?: { term_class: string; bindings: Binding[] }[]
}

/** The last segment of a class IRI (backend `local_name`): a class form's name when the data model has no label (ADR-0031 § 3). */
export function localName(iri: string): string {
  return (
    iri
      .replace(/[/#]+$/, "")
      .split(/[/#]/)
      .pop() ?? iri
  )
}
