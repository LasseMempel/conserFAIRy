import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  addOrganisationMember,
  changeOrganisationMemberRole,
  getOrganisation,
  removeOrganisationMember,
} from "@/api/app/sdk.gen"
import {
  getOrganisationQueryKey,
  listOrganisationMembersOptions,
  listOrganisationsOptions,
  listOrganisationMembersQueryKey,
} from "@/api/app/@tanstack/react-query.gen"
import type { OrganisationMemberIn } from "@/api/app/types.gen"
import type { MemberMutations, MemberScope } from "@/components/members/member-types"

export type OrganisationRole = OrganisationMemberIn["role"]

/** Organisation roles; a new member is a plain member unless the admin chooses more. */
export const ORGANISATION_SCOPE: MemberScope<OrganisationRole> = {
  roles: ["admin", "member"],
  defaultRole: "member",
  texts: "organisation",
}

/** The organisations the caller belongs to (any role), for "Belongs to" when starting a project (ADR-0026 C6). */
export function useMyOrganisations() {
  return useQuery({ ...listOrganisationsOptions(), select: (organisations) => organisations.filter((o) => o.role) })
}

/** One organisation (public); `null` when the segment is unknown. */
export function useOrganisation(segment: string) {
  return useQuery({
    queryKey: getOrganisationQueryKey({ path: { segment } }),
    queryFn: async ({ signal }) => {
      const { data, error, response } = await getOrganisation({ path: { segment }, signal })
      if (response?.status === 404) return null
      if (error !== undefined || !data) throw error ?? new Error("empty response")
      return data
    },
  })
}

/** The organisation's members (readable by its members); fetched only when `enabled`. */
export function useOrganisationMembers(segment: string, enabled: boolean) {
  return useQuery({ ...listOrganisationMembersOptions({ path: { segment } }), enabled })
}

/** Add, change and remove members (admins only; the API keeps the last admin). Each refetches the members and the organisation,
 * since the caller's own role may have changed. */
export function useOrganisationMemberMutations(segment: string): MemberMutations<OrganisationRole> {
  const queryClient = useQueryClient()
  const path = { segment }
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: listOrganisationMembersQueryKey({ path }) }),
      queryClient.invalidateQueries({ queryKey: getOrganisationQueryKey({ path }) }),
    ])
  const add = useMutation({
    mutationFn: async (body: OrganisationMemberIn) =>
      (await addOrganisationMember({ path, body, throwOnError: true })).data,
    onSuccess: refresh,
  })
  const change = useMutation({
    mutationFn: async ({ orcid, role }: { orcid: string; role: OrganisationRole }) =>
      (await changeOrganisationMemberRole({ path: { segment, orcid }, body: { role }, throwOnError: true })).data,
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (orcid: string) => {
      await removeOrganisationMember({ path: { segment, orcid }, throwOnError: true })
    },
    onSuccess: refresh,
  })
  return { add, change, remove }
}
