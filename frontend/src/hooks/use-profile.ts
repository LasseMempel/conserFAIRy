import { useMemo } from "react"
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
import { groupCandidates } from "@/lib/candidate-groups"
import type { ClassForm } from "@/lib/class-forms"

/** The working copy of a profile with its revision (optimistic lock) and the widgets per value kind (WP-022). */
export function useProfile(slug: string) {
  return useQuery(getProfileOptions({ path: { slug } }))
}

/**
 * The properties a section of class `cls` may add as fields, grouped (WP-094, WP-136): the data model's own, those of the releases
 * it builds on (also through more general classes) and the reverse relations.
 */
export function useFieldCandidates(slug: string, cls: string) {
  const query = (reverse: boolean) => ({
    ...profilePropertiesOptions({ path: { slug }, query: { class: cls, inherited: true, reverse } }),
    staleTime: 5 * 60_000,
  })
  const forward = useQuery(query(false))
  const reverse = useQuery(query(true))
  const groups = useMemo(
    () => (forward.data && reverse.data ? groupCandidates(forward.data, reverse.data) : undefined),
    [forward.data, reverse.data]
  )
  return { groups, isLoading: forward.isLoading || reverse.isLoading, error: forward.error ?? reverse.error }
}

/** The properties that identify things of class `cls` (candidates with role `identifier`, WP-137): offered first as identifier field. */
export function useIdentifyingProperties(slug: string, cls: string): Set<string> {
  const { groups } = useFieldCandidates(slug, cls)
  return useMemo(
    () =>
      new Set(
        (groups ?? [])
          .flatMap((g) => g.items)
          .filter((c) => c.role === "identifier" && !c.reverse)
          .map((c) => c.uri)
      ),
    [groups]
  )
}

/** The classes of a data model release (WP-112): what a new form can document; loaded once both are chosen. */
export function useReleaseClasses(slug: string, version: string) {
  return useQuery({
    ...releaseClassesOptions({ path: { slug, version } }),
    enabled: Boolean(slug && version),
    staleTime: 5 * 60_000,
  })
}

/** What a new form builds on (WP-112): a data model release and the class of its first class form. */
export type FormBase = { ontology: string; version: string; default_class: string }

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
    mutationFn: async (body: { revision: number; class_forms: ClassForm[]; default_class: string }) =>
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
