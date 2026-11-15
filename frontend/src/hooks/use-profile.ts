import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createRelease, deriveProfile, moveProfileOntology, startProfile, updateProfile } from "@/api/app/sdk.gen"
import {
  getProfileOptions,
  getProfileQueryKey,
  getProjectQueryKey,
  listReleasesQueryKey,
  profilePropertiesOptions,
  releaseClassesOptions,
} from "@/api/app/@tanstack/react-query.gen"
import type { ProfileOut } from "@/api/app/types.gen"
import { invalidateProjects } from "@/hooks/use-projects"
import type { ProfileField, ProfileGroup } from "@/lib/profile-draft"

/** The working copy of a profile with its revision (optimistic lock) and the widgets per value kind (WP-022). */
export function useProfile(slug: string) {
  return useQuery(getProfileOptions({ path: { slug } }))
}

/** Properties of the form's data model that a section of class `cls` may add as fields (WP-094); loaded while `enabled`. */
export function usePropertyCandidates(slug: string, cls: string, inherited: boolean, enabled: boolean) {
  return useQuery({
    ...profilePropertiesOptions({ path: { slug }, query: { class: cls, inherited } }),
    enabled,
    staleTime: 5 * 60_000,
  })
}

/** The classes of a data model release (WP-112): what a new form can document; loaded once both are chosen. */
export function useReleaseClasses(slug: string, version: string) {
  return useQuery({
    ...releaseClassesOptions({ path: { slug, version } }),
    enabled: Boolean(slug && version),
    staleTime: 5 * 60_000,
  })
}

/** What a new form builds on (WP-112): a data model release and the class the form documents. */
export type FormBase = { ontology: string; version: string; root_class: string }

/** Starts the empty form of a profile project that has none (WP-112); the designer then shows it. */
export function useStartProfile(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: FormBase) => (await startProfile({ path: { slug }, body, throwOnError: true })).data,
    onSuccess: (profile) => {
      queryClient.setQueryData(getProfileQueryKey({ path: { slug } }), profile)
      return queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) })
    },
  })
}

export function useSaveProfile(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: { revision: number; fields: ProfileField[]; groups: ProfileGroup[] }) =>
      (await updateProfile({ path: { slug }, body, throwOnError: true })).data,
    onSuccess: (profile) => {
      queryClient.setQueryData(getProfileQueryKey({ path: { slug } }), profile)
      return queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) })
    },
  })
}

/** Moves the working copy to a newer data model release (WP-099); a dry run only returns the report. */
export function useMoveOntology(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: { version: string; revision: number; dry_run?: boolean }) =>
      (await moveProfileOntology({ path: { slug }, body, throwOnError: true })).data,
    onSuccess: (result, body) => {
      if (body.dry_run) return
      queryClient.setQueryData(getProfileQueryKey({ path: { slug } }), result.profile)
      return queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) })
    },
  })
}

/** Takes over a profile the API returned (the `current` of a 409), so the next save is based on its revision. */
export function useReplaceProfile(slug: string) {
  const queryClient = useQueryClient()
  return (profile: ProfileOut) => queryClient.setQueryData(getProfileQueryKey({ path: { slug } }), profile)
}

/** The current profile from a stale-write 409 (`{detail, current}`), if the error is one. */
export function staleProfile(error: unknown): ProfileOut | null {
  if (!error || typeof error !== "object" || !("current" in error)) return null
  const current = (error as { current?: unknown }).current
  return current && typeof current === "object" && "revision" in current ? (current as ProfileOut) : null
}

/** Publish a version (release) of any project kind. */
export function usePublishVersion(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (version: string) =>
      (await createRelease({ path: { slug }, body: { version }, throwOnError: true })).data,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listReleasesQueryKey({ path: { slug } }) }),
        queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) }),
      ]),
  })
}

/** Copy a released profile into a new project the caller owns. */
export function useMakeCopy(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: { version: string; slug: string; title: Record<string, string> }) =>
      (await deriveProfile({ path: { slug }, body, throwOnError: true })).data,
    onSuccess: () => invalidateProjects(queryClient),
  })
}
