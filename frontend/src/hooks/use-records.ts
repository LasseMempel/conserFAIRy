import { useMemo, useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import { createRecord, deleteRecord, deprecateRecord, pinProfile, updateRecord } from "@/api/app/sdk.gen"
import {
  getProjectQueryKey,
  getRecordOptions,
  getRecordQueryKey,
  listRecordsOptions,
  recordIdentifiersOptions,
  recordSchemaOptions,
  searchRecordsOptions,
} from "@/api/app/@tanstack/react-query.gen"
import type { ListRecordsData, RecordOut } from "@/api/app/types.gen"
import type { RootUi, Schema } from "@/components/record-form/schema"
import { invalidateConnections } from "@/hooks/use-connections"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { invalidateGraphs } from "@/hooks/use-neighbourhood"
import { useProjects } from "@/hooks/use-projects"
import type { Deprecate, Deprecation } from "@/hooks/use-resources"
import { notationUnder } from "@/lib/records"

export type IssueFilter = NonNullable<NonNullable<ListRecordsData["query"]>["issues"]>
export type RecordSchemas = { structure: Schema; conformance: Schema; ui: RootUi }
export const PAGE_SIZE = 50

/** Refetch record lists, single records, the project (revision, pinned profile), connections (WP-162) and graphs (WP-231). */
function invalidateRecords(queryClient: QueryClient, slug: string) {
  return Promise.all([
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey[0] as { _id?: string; path?: { slug?: string } } | undefined
        return (
          ["listRecords", "getRecord", "recordSchema", "recordIdentifiers"].includes(key?._id ?? "") &&
          key?.path?.slug === slug
        )
      },
    }),
    queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) }),
    invalidateConnections(queryClient),
    invalidateGraphs(queryClient),
  ])
}

/** One page of records; replaced ones only with `replaced` (WP-163). */
export function useRecords(slug: string, issues: IssueFilter | undefined, offset: number, replaced = false) {
  const status = replaced ? "all" : undefined
  return useQuery(listRecordsOptions({ path: { slug }, query: { issues, status, limit: PAGE_SIZE, offset } }))
}

/** At most this many records of one class per list (the server's page limit, as the graph cap). */
const CLASS_LIST_LIMIT = 500

/**
 * The records of each class in `classes` (the graph panel's groups, WP-235): one query per class, only its count (one record)
 * until it is in `loaded`, then its records (up to the page limit); `records` none while they are not loaded.
 */
export function useRecordsByClass(slug: string, classes: string[], loaded: ReadonlySet<string>) {
  const results = useQueries({
    queries: classes.map((type) => ({
      ...listRecordsOptions({ path: { slug }, query: { type, limit: loaded.has(type) ? CLASS_LIST_LIMIT : 1 } }),
      placeholderData: keepPreviousData,
    })),
  })
  return results.map((result, i) => ({
    count: result.data?.count,
    records: loaded.has(classes[i]) && !result.isPlaceholderData ? result.data?.items : undefined,
  }))
}

/** The minimum length of a search text (WP-139 task 5). */
export const SEARCH_MIN = 2

/** Records of this project whose name or code contains the text (the graph's search, WP-231), after the user stopped typing. */
export function useRecordSearch(slug: string, text: string) {
  const q = useDebouncedValue(text.trim(), 300)
  return useQuery({
    ...listRecordsOptions({ path: { slug }, query: { q, limit: 20 } }),
    enabled: q.length >= SEARCH_MIN,
  })
}

/** The search over things of any class (the same-as pickers of a record). */
export const ANY_CLASS = ""

/**
 * Things of `cls` (or its subclasses; `ANY_CLASS`: of every class form, WP-162 D2) to pick, grouped: this project, the user's
 * other documentation projects, public ones (WP-139, ADR-0028 § 6); after the user stopped typing, from `SEARCH_MIN` characters
 * on. No `cls`: nothing is searched.
 */
export function useThingSearch(slug: string, cls: string | undefined, text: string, enabled = true) {
  const q = useDebouncedValue(text.trim(), 300)
  return useQuery({
    ...searchRecordsOptions({ query: { q, class: cls ?? "", slug } }),
    enabled: enabled && cls !== undefined && q.length >= SEARCH_MIN,
  })
}

/** The documentation project the caller may read whose namespace holds the record at `uri`, with its address; else null. */
export function useRecordAt(uri: string) {
  const projects = useProjects("documentation")
  for (const project of projects.data ?? []) {
    const address = notationUnder(project.effective_namespace, uri)
    if (address) return { project, address }
  }
  return null
}

export function useRecord(slug: string, id: string | undefined) {
  return useQuery({ ...getRecordOptions({ path: { slug, record_id: id ?? "" } }), enabled: Boolean(id) })
}

/**
 * The three schemas of one class form of the pinned profile release (`pinned`: its version; none = not pinned or not known yet,
 * nothing is loaded; `cls`: the class, none = the default class form); `data` only when all are loaded. Version and class are part
 * of the key, so a re-pin seen in the project (refetched on focus) reloads them; the previous schemas stay until the new ones are
 * complete, so an open form keeps its state (WP-074, AUDIT-23). Callers remount per class (WP-135).
 */
export function useRecordSchemas(slug: string, pinned: string | undefined, cls?: string) {
  const results = useQueries({
    queries: (["structure", "conformance", "ui"] as const).map((kind) => {
      const options = recordSchemaOptions({ path: { slug }, query: { kind, class: cls } })
      return {
        ...options,
        queryKey: [...options.queryKey, { pinned }] as unknown as typeof options.queryKey,
        enabled: Boolean(pinned),
        staleTime: Infinity,
      }
    }),
  })
  const [structure, conformance, ui] = results.map((r) => r.data)
  const current = useMemo(
    () => (structure && conformance && ui ? ({ structure, conformance, ui } as RecordSchemas) : undefined),
    [structure, conformance, ui]
  )
  const [last, setLast] = useState(current)
  if (current && current !== last) setLast(current)
  const data = current ?? last
  return {
    data,
    isLoading: !data && results.some((r) => r.isLoading),
    error: results.find((r) => r.error)?.error ?? null,
  }
}

/** Identifiers already used in this project for the target class, after the user stopped typing (≥ 2 characters). */
export function useIdentifierSuggestions(slug: string, targetClass: string | undefined, text: string) {
  const term = useDebouncedValue(text.trim(), 300)
  return useQuery({
    ...recordIdentifiersOptions({ path: { slug }, query: { class: targetClass ?? "", q: term } }),
    enabled: Boolean(targetClass) && term.length >= 2,
  })
}

type Write = { id: string; data: Record<string, unknown>; updatedAt: string }

export function useRecordMutations(slug: string) {
  const queryClient = useQueryClient()
  const refresh = () => invalidateRecords(queryClient, slug)
  /** A saved record: its query starts from the result (the address never changes, ADR-0031 § 2). */
  const saved = (result: RecordOut) => {
    queryClient.setQueryData(getRecordQueryKey({ path: { slug, record_id: result.id } }), result)
    return refresh()
  }
  const create = useMutation({
    mutationFn: async ({ data, cls, notation }: { data: Record<string, unknown>; cls?: string; notation?: string }) =>
      (
        await createRecord({
          path: { slug },
          body: { data, class: cls, notation: notation || null },
          throwOnError: true,
        })
      ).data,
    onSuccess: refresh,
  })
  const update = useMutation({
    mutationFn: async ({ id, data, updatedAt }: Write) =>
      (await updateRecord({ path: { slug, record_id: id }, body: { data, updated_at: updatedAt }, throwOnError: true }))
        .data,
    onSuccess: saved,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await deleteRecord({ path: { slug, record_id: id }, throwOnError: true })
    },
    onSuccess: refresh,
  })
  return { create, update, remove }
}

/** No longer in use, optionally replaced (ADR-0031 § 4), for the shared deprecate dialog; the replacement's linked lists change
 * too, so every record of the project is refetched. */
export function useRecordDeprecation(slug: string, id: string): Deprecate {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: async ({ replacedBy, updatedAt }: Deprecation) =>
      (
        await deprecateRecord({
          path: { slug, record_id: id },
          body: { replaced_by: replacedBy, updated_at: updatedAt },
          throwOnError: true,
        })
      ).data,
    onSuccess: () => invalidateRecords(queryClient, slug),
    onError: (error) => (staleCurrent(error) ? invalidateRecords(queryClient, slug) : undefined),
  })
  return {
    send: (deprecation, onSuccess) => mutation.mutate(deprecation, { onSuccess }),
    pending: mutation.isPending,
    error: mutation.error,
    newer: staleCurrent(mutation.error)?.updated_at ?? null,
    reset: mutation.reset,
  }
}

/** The current record from a stale-write 409 (`{detail, current: {data, updated_at}}`), if the error is one. */
export function staleCurrent(error: unknown): Pick<RecordOut, "data" | "updated_at"> | null {
  if (!error || typeof error !== "object" || !("current" in error)) return null
  const current = (error as { current?: unknown }).current
  if (!current || typeof current !== "object") return null
  const { data, updated_at } = current as { data?: unknown; updated_at?: unknown }
  return data && typeof data === "object" && typeof updated_at === "string"
    ? { data: data as Record<string, unknown>, updated_at }
    : null
}

export function usePinProfile(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: { profile: string; version: string; dry_run?: boolean }) =>
      (await pinProfile({ path: { slug }, body, throwOnError: true })).data,
    onSuccess: (_, body) => (body.dry_run ? undefined : invalidateRecords(queryClient, slug)),
  })
}
