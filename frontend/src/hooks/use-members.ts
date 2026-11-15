import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { addMember, changeMemberRole, removeMember } from "@/api/app/sdk.gen"
import { getProjectQueryKey, listMembersOptions, listMembersQueryKey } from "@/api/app/@tanstack/react-query.gen"
import type { MemberIn } from "@/api/app/types.gen"

export type Role = MemberIn["role"]
export const ROLES: Role[] = ["owner", "editor", "contributor", "viewer"]

/** The members of a project (readable by everyone who can read the project). */
export function useMembers(slug: string) {
  return useQuery(listMembersOptions({ path: { slug } }))
}

/** Add, change and remove members (owners only; the API enforces the last-owner rule). Each refetches the members and the
 * project, since the caller's own role may have changed. */
export function useMemberMutations(slug: string) {
  const queryClient = useQueryClient()
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: listMembersQueryKey({ path: { slug } }) }),
      queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) }),
    ])
  const add = useMutation({
    mutationFn: async (body: MemberIn) => (await addMember({ path: { slug }, body, throwOnError: true })).data,
    onSuccess: refresh,
  })
  const change = useMutation({
    mutationFn: async ({ orcid, role }: { orcid: string; role: Role }) =>
      (await changeMemberRole({ path: { slug, orcid }, body: { role }, throwOnError: true })).data,
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (orcid: string) => {
      await removeMember({ path: { slug, orcid }, throwOnError: true })
    },
    onSuccess: refresh,
  })
  return { add, change, remove }
}
