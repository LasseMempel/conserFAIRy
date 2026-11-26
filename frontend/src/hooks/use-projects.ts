import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { createProject, deleteProject, getProject, pinProfile, startProfile } from "@/api/app/sdk.gen"
import { getProjectQueryKey, listProjectsOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ListProjectsData, ProjectCreate } from "@/api/app/types.gen"
import type { FormBase } from "@/hooks/use-profile"

export type Kind = NonNullable<NonNullable<ListProjectsData["query"]>["kind"]>
// Order of lists and choices: documenting first (ADR-0023).
export const KINDS: Kind[] = ["documentation", "profile", "vocabulary", "ontology"]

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
export function useProject(slug: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: getProjectQueryKey({ path: { slug } }),
    queryFn: async ({ signal }) => {
      const { data, error, response } = await getProject({ path: { slug }, signal })
      if (response?.status === 404) return null
      if (error !== undefined || !data) throw error ?? new Error("empty response")
      return data
    },
  })
}

/** The form version a new documentation project starts with (WP-071 B5). */
export type FormVersion = { profile: string; version: string }

/**
 * Create a project; a documentation project can choose its form version and a form its data model and class in the same step (two
 * API calls). If the second call fails, the project still exists and its records page or form designer asks again, so the project is
 * returned either way.
 */
export function useCreateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ form, base, ...body }: ProjectCreate & { form?: FormVersion; base?: FormBase }) => {
      const project = (await createProject({ body, throwOnError: true })).data
      // errors come back as a value, not thrown
      if (form) await pinProfile({ path: { slug: project.slug }, body: form })
      if (base) await startProfile({ path: { slug: project.slug }, body: base })
      return project
    },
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
