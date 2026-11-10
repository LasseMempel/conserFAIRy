import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query"
import {
  getResourceOptions, getSchemeOptions, listResourcesOptions, registryPropertiesOptions, resourceTreeOptions,
} from "@/api/app/@tanstack/react-query.gen"
import { buildTree } from "@/lib/tree"

export const CONCEPT = "skos:Concept"
export const CLASS = "owl:Class"
export const OBJECT_PROPERTY = "owl:ObjectProperty"
export const DATATYPE_PROPERTY = "owl:DatatypeProperty"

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

export type PageQuery = { type: string; q?: string; limit: number; offset: number }

/** One page of resources; the previous page stays visible while the next loads. */
export function useResourcePage(slug: string, { type, q, limit, offset }: PageQuery) {
  return useQuery({
    ...listResourcesOptions({ path: { slug }, query: { type, q: q || undefined, limit, offset } }),
    placeholderData: keepPreviousData,
  })
}

export function useResource(slug: string, localId: string | null) {
  return useQuery({ ...getResourceOptions({ path: { slug }, query: { local_id: localId ?? "" } }), enabled: Boolean(localId) })
}

/** Property registry of a type (labels, grouping, kinds; ADR-0012/0016). Static, so cached for the session. */
export function useRegistry(type: string) {
  return useQuery({ ...registryPropertiesOptions({ path: { type } }), staleTime: Infinity })
}

export function useScheme(slug: string) {
  return useQuery(getSchemeOptions({ path: { slug } }))
}
