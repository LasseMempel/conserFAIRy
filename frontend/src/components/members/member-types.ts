import type { UseMutationResult } from "@tanstack/react-query"
import type en from "@/i18n/en.json"

/** A role with a translated name (`roles.*`): project and organisation roles. */
export type RoleName = keyof typeof en.roles

/** One member as the project and organisation APIs list them; `orcid` is null for accounts without an ORCID iD. */
export type MemberRow<R extends RoleName> = { orcid: string | null; display_name: string; role: R }

/** Adding a member or changing a role: the person's ORCID iD and the role. */
export type MemberChange<R extends RoleName> = { orcid: string; role: R }

/** What the member components change, given by the caller (project or organisation, WP-184). */
export type MemberMutations<R extends RoleName> = {
  add: UseMutationResult<unknown, unknown, MemberChange<R>>
  change: UseMutationResult<unknown, unknown, MemberChange<R>>
  remove: UseMutationResult<void, unknown, string>
}

/** Where the members belong: the roles offered, the role of a new member and the texts that name the place
 * (`members.scopes.<texts>.*`). */
export type MemberScope<R extends RoleName> = {
  roles: readonly R[]
  defaultRole: R
  texts: "project" | "organisation"
}

/** Everything the member list needs besides the members themselves. */
export type MemberControls<R extends RoleName> = {
  scope: MemberScope<R>
  mutations: MemberMutations<R>
  /** Whether the caller may add, change and remove members (only hides controls; the API decides). */
  manage: boolean
  ownOrcid: string | null
  /** Called after the caller removed themselves. */
  onRemovedSelf?: () => void
}
