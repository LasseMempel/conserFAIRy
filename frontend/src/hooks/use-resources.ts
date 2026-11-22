import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import {
  createResource,
  deleteResource,
  deprecateResource,
  getResource,
  listResources,
  updateResource,
} from "@/api/app/sdk.gen"
import {
  getResourceOptions,
  listResourcesOptions,
  listResourcesQueryKey,
  registryPropertiesOptions,
  resourceTreeOptions,
} from "@/api/app/@tanstack/react-query.gen"
import type { ListResourcesData, PropertyOut, Ref, ResourceOut } from "@/api/app/types.gen"
import { movedChange, type Move } from "@/lib/move"
import { buildTree } from "@/lib/tree"

export const CONCEPT = "skos:Concept"
export const CLASS = "owl:Class"
export const OBJECT_PROPERTY = "owl:ObjectProperty"
export const DATATYPE_PROPERTY = "owl:DatatypeProperty"

/** The field that links an entry to its parent, per type (backend: `registry.register(…, hierarchy=…)`). */
export const HIERARCHY: Record<string, string> = {
  [CONCEPT]: "broader",
  [CLASS]: "subClassOf",
  [OBJECT_PROPERTY]: "subPropertyOf",
  [DATATYPE_PROPERTY]: "subPropertyOf",
}

/** The whole hierarchy of one type (one request, ETag-cached by the backend), built for rendering. */
export function useResourceTree(slug: string, type: string, lang: string) {
  return useQuery({ ...resourceTreeOptions({ path: { slug }, query: { type, lang } }), select: buildTree })
}

/** Several hierarchies merged into one lookup (e.g. both property kinds plus classes for domain/range labels). */
export function useMergedTree(slug: string, types: string[], lang: string) {
  return useQueries({
    queries: types.map((type) => resourceTreeOptions({ path: { slug }, query: { type, lang } })),
    combine: (results) => ({
      data: results.every((r) => r.data) ? buildTree(results.flatMap((r) => r.data ?? [])) : undefined,
      isLoading: results.some((r) => r.isLoading),
      error: results.find((r) => r.error)?.error ?? null,
    }),
  })
}

/** `sort`, `lang`, `missing`, `status`, `under`: the list's order and filters (WP-117). */
export type PageQuery = { type: string; q?: string; limit: number; offset: number } & Pick<
  NonNullable<ListResourcesData["query"]>,
  "sort" | "lang" | "missing" | "status" | "under"
>

/** One page of resources; the previous page stays visible while the next loads. Keyed under `listResources`, so writes refetch it. */
export function useResourcePage(slug: string, { q, ...query }: PageQuery) {
  return useQuery({
    ...listResourcesOptions({ path: { slug }, query: { ...query, q: q || undefined } }),
    placeholderData: keepPreviousData,
  })
}

/** The server's page cap (`NINJA_PAGINATION_MAX_LIMIT`, WP-080). */
export const MAX_PAGE = 500

/** Every resource of a type, page after page of `MAX_PAGE` until the count is reached (WP-116, Q86): one request below the cap.
 * Keyed under `listResources`, so writes refetch it like the table pages. */
export function useAllResources(slug: string, type: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...listResourcesQueryKey({ path: { slug }, query: { type, limit: MAX_PAGE } }), "all"] as const,
    queryFn: async ({ signal }) => {
      const items: ResourceOut[] = []
      for (;;) {
        const page = (
          await listResources({
            path: { slug },
            query: { type, limit: MAX_PAGE, offset: items.length },
            signal,
            throwOnError: true,
          })
        ).data
        items.push(...page.items)
        if (!page.items.length || items.length >= page.count) return { count: page.count, items }
      }
    },
  })
}

export function useResource(slug: string, localId: string | null) {
  return useQuery({
    ...getResourceOptions({ path: { slug }, query: { local_id: localId ?? "" } }),
    enabled: Boolean(localId),
  })
}

/** Property registry of a type (labels, grouping, kinds; ADR-0012/0016). Static, so cached for the session. */
export function useRegistry(type: string) {
  return useQuery({ ...registryPropertiesOptions({ path: { type } }), staleTime: Infinity })
}

/** After a write: trees (ETag-revalidated), table pages, single entries, the CRM hints and the header (its revision moved) are refetched; `except`: a deleted
 * entry, whose open panel would otherwise refetch it into a 404 before it closes. */
export function invalidateResources(queryClient: QueryClient, slug: string, except?: string) {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey[0] as
        | { _id?: string; path?: { slug?: string }; query?: { local_id?: string } }
        | undefined
      if (except !== undefined && key?._id === "getResource" && key.query?.local_id === except) return false
      return (
        ["resourceTree", "listResources", "getResource", "getScheme", "getOntologyHeader", "ontologyChecks"].includes(
          key?._id ?? ""
        ) && key?.path?.slug === slug
      )
    },
  })
}

/** A new concept, class or property; the server mints its code. */
export function useCreateResource(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ type, data }: { type: string; data: Record<string, unknown> }) =>
      (await createResource({ path: { slug }, body: { type, data }, throwOnError: true })).data,
    onSuccess: () => invalidateResources(queryClient, slug),
  })
}

/** Saves an entry with the `updated_at` its form was read at (ADR-0024); a newer entry answers 409 with `current`. `type`: a property
 * switching between value and relation (WP-146; 409 `resource.type_released` once it is published). */
export function useUpdateResource(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      localId,
      data,
      updatedAt,
      type,
    }: {
      localId: string
      data: Record<string, unknown>
      updatedAt: string
      type?: string
    }) =>
      (
        await updateResource({
          path: { slug },
          query: { local_id: localId },
          body: { data, updated_at: updatedAt, type },
          throwOnError: true,
        })
      ).data,
    onSuccess: () => invalidateResources(queryClient, slug),
  })
}

/** How a change turns an entry, as just read from the server, into the data to save (`properties`: its registry). */
export type Change = (current: ResourceOut, properties: PropertyOut[]) => Record<string, unknown>

/** Changes an entry without a form (tree moves, graph connections): reads the current entry first, then saves `change(current)` like
 * an edit with that entry's `updated_at` (ADR-0024); a newer entry still answers 409, after which everything is refetched. */
export function useChangeResource(slug: string) {
  const queryClient = useQueryClient()
  const update = useUpdateResource(slug)
  return useMutation({
    mutationFn: async ({ localId, change }: { localId: string; change: Change }) => {
      const current = (await getResource({ path: { slug }, query: { local_id: localId }, throwOnError: true })).data
      const properties = await queryClient.fetchQuery({
        ...registryPropertiesOptions({ path: { type: current.type } }),
        staleTime: Infinity,
      })
      return update.mutateAsync({ localId, data: change(current, properties), updatedAt: current.updated_at })
    },
    onError: (error) => {
      if (staleResource(error)) return invalidateResources(queryClient, slug)
    },
  })
}

/** Moves an entry to another parent in its tree (WP-033), as a change of its current version. */
export function useMoveResource(slug: string) {
  const change = useChangeResource(slug)
  return useMutation({
    mutationFn: ({ localId, ...move }: Move & { localId: string }) =>
      change.mutateAsync({ localId, change: movedChange(move) }),
  })
}

/** Marks an entry as no longer in use, optionally replaced (ADR-0004), with the `updated_at` it was read at; 409 like a save. */
export function useDeprecateResource(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      localId,
      replacedBy,
      updatedAt,
    }: {
      localId: string
      replacedBy: Ref | null
      updatedAt: string
    }) =>
      (
        await deprecateResource({
          path: { slug },
          query: { local_id: localId },
          body: { replaced_by: replacedBy, updated_at: updatedAt },
          throwOnError: true,
        })
      ).data,
    onSuccess: () => invalidateResources(queryClient, slug),
    onError: (error) => {
      if (staleResource(error)) return invalidateResources(queryClient, slug)
    },
  })
}

/** What the shared deprecate dialog sends: the replacement (or none) and the version it was decided on (ADR-0024). */
export type Deprecation = { replacedBy: Ref | null; updatedAt: string }

/** A deprecation of one resource or record for the shared dialog; `newer`: the `updated_at` a stale answer (409) carries. */
export type Deprecate = {
  send: (deprecation: Deprecation, onSuccess: () => void) => void
  pending: boolean
  error: unknown
  newer: string | null
  reset: () => void
}

/** `useDeprecateResource` bound to one entry. */
export function useResourceDeprecation(slug: string, localId: string): Deprecate {
  const mutation = useDeprecateResource(slug)
  return {
    send: (deprecation, onSuccess) => mutation.mutate({ localId, ...deprecation }, { onSuccess }),
    pending: mutation.isPending,
    error: mutation.error,
    newer: staleResource(mutation.error)?.updated_at ?? null,
    reset: mutation.reset,
  }
}

/** Deletes an unpublished entry; everything but its own detail is refetched. */
export function useDeleteResource(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (localId: string) => {
      await deleteResource({ path: { slug }, query: { local_id: localId }, throwOnError: true })
    },
    onSuccess: (_, localId) => invalidateResources(queryClient, slug, localId),
  })
}

/** The current entry a stale save (409 `resource.stale`) sends back, or null for any other error. */
export function staleResource(error: unknown): ResourceOut | null {
  if (!error || typeof error !== "object" || !("current" in error)) return null
  const current = (error as { current?: unknown }).current
  return current && typeof current === "object" && "updated_at" in current ? (current as ResourceOut) : null
}
