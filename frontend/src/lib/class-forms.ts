import type { Binding } from "@/components/vocabulary-picker/types"
import type { ProfileField, ProfileGroup } from "@/lib/profile-draft"

/** One class form of a profile (ADR-0028 § 3, domain model § Profiles and records): the fields of one class. Edited through
 * `FormsDraft` (WP-156). */
export type ClassForm = {
  class: string
  word: string
  identifier_field?: string | null
  fields: ProfileField[]
  groups: ProfileGroup[]
  vocabulary_defaults?: { term_class: string; bindings: Binding[] }[]
}
