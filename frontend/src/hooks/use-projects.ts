import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { createProject, deleteProject, getProject } from "@/api/app/sdk.gen"
import { getProjectQueryKey, listProjectsOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ListProjectsData, ProjectCreate } from "@/api/app/types.gen"

export type Kind = NonNullable<NonNullable<ListProjectsData["query"]>["kind"]>
export const KINDS: Kind[] = ["vocabulary", "ontology", "profile", "documentation"]

/** Refetch every project list and detail (after create, import, delete). */
export function invalidateProjects(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const id = (query.queryKey[0] as { _id?: string } | undefined)?._id
      return id === "listProjects" || id === "getProject"
    },
  })
}

/** Projects visible to the caller (public ones for anonymous users), optionally of one kind. */
export function useProjects(kind?: Kind) {
  return useQuery(listProjectsOptions(kind ? { query: { kind } } : undefined))
}

/** One project; `null` when it does not exist or is not visible (the API answers 404 for both). */
export function useProject(slug: string) {
  return useQuery({
    queryKey: getProjectQueryKey({ path: { slug } }),
    queryFn: async ({ signal }) => {
      const { data, error, response } = await getProject({ path: { slug }, signal })
      if (response?.status === 404) return null
      if (error !== undefined || !data) throw error ?? new Error("empty response")
      return data
    },
  })
}

export function useCreateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: ProjectCreate) => (await createProject({ body, throwOnError: true })).data,
    onSuccess: () => invalidateProjects(queryClient),
  })
}

export function useDeleteProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (slug: string) => {
      await deleteProject({ path: { slug }, throwOnError: true })
    },
    onSuccess: () => invalidateProjects(queryClient),
  })
}
