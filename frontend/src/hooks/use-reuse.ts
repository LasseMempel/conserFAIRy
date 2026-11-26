import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query"
import { addImport, addReusedElements, getProject, getRelease, removeReusedElement } from "@/api/app/sdk.gen"
import type { ImportedRelease, ProjectOut, ReleaseRef } from "@/api/app/types.gen"
import { invalidateProjects } from "@/hooks/use-projects"
import { CLASS, DATATYPE_PROPERTY, invalidateResources, OBJECT_PROPERTY } from "@/hooks/use-resources"
import { pickLang, type LangMap } from "@/lib/lang"
import { isAbsoluteId } from "@/lib/resources"

/** An ontology project with the releases it builds on (`ProjectDetailOut.imports`, WP-053). */
export type ReusingProject = ProjectOut & { imports?: ImportedRelease[] }

/** What an element is: a class, or a property (object or datatype). */
export type ElementKind = "class" | "property"

/** A class or property of a release the project builds on (`from`). */
export type BuiltOnElement = {
  uri: string
  type: string
  kind: ElementKind
  label: LangMap
  definition: LangMap
  deprecated: boolean
  from: ImportedRelease
}

type SnapshotRow = { local_id: string; type: string; status?: string; data?: { label?: LangMap; definition?: LangMap } }
type Snapshot = { project?: { namespace?: string | null }; resources?: SnapshotRow[] }

export function elementKind(type: string): ElementKind | null {
  if (type === CLASS) return "class"
  return type === OBJECT_PROPERTY || type === DATATYPE_PROPERTY ? "property" : null
}

/** The classes and properties of one release by full URI: kept URIs as they are, minted ids under the release's namespace,
 * as the server compares them (`ReleaseService.resources_by_uri`). That namespace is the snapshot's stored one, else the
 * project's `effective_namespace` from the server, which includes an organisation's segment (`BASE_URI/segment/slug/`,
 * ADR-0026 C4) and equals the release's, since slug, organisation and namespace are fixed once released. Never built here.
 * Releases never change, so they are read once. */
async function releaseElements(from: ImportedRelease, signal: AbortSignal): Promise<BuiltOnElement[]> {
  const { project, version } = from
  const snapshot = (await getRelease({ path: { slug: project, version }, signal, throwOnError: true })).data as Snapshot
  const namespace =
    snapshot.project?.namespace ||
    (await getProject({ path: { slug: project }, signal, throwOnError: true })).data.effective_namespace
  return (snapshot.resources ?? []).flatMap((row) => {
    const kind = elementKind(row.type)
    if (!kind) return []
    const uri = isAbsoluteId(row.local_id) ? row.local_id : namespace + row.local_id
    const deprecated = row.status === "deprecated"
    return [
      {
        uri,
        type: row.type,
        kind,
        label: row.data?.label ?? {},
        definition: row.data?.definition ?? {},
        deprecated,
        from,
      },
    ]
  })
}

/** Whether the project may build on other ontologies and take elements from them: every editable one (ADR-0032 § 3). */
export function mayBuildOn(project: Pick<ProjectOut, "kind" | "origin">): boolean {
  return project.kind === "ontology" && project.origin !== "frozen"
}

/** The elements of every release the project builds on (none for other projects); `sourceOf` names the ontology (slug) a URI comes
 * from. */
export function useBuiltOn(project: ReusingProject) {
  const imports = mayBuildOn(project) ? (project.imports ?? []) : []
  return useQueries({
    queries: imports.map((ref) => ({
      queryKey: ["releaseElements", ref.project, ref.version] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => releaseElements(ref, signal),
      staleTime: Infinity,
    })),
    combine: (results) => {
      const elements = results.flatMap((r) => r.data ?? [])
      return {
        imports,
        elements,
        isLoading: results.some((r) => r.isLoading),
        error: results.find((r) => r.error)?.error ?? null,
        sourceOf: (uri: string) => elements.find((e) => e.uri === uri)?.from.project ?? null,
      }
    },
  })
}

export type BuiltOn = ReturnType<typeof useBuiltOn>

/** "Add another ontology": builds on one more release; the project detail (its `imports`) and its entries are refetched. */
export function useAddImport(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ref: ReleaseRef) => (await addImport({ path: { slug }, body: ref, throwOnError: true })).data,
    onSuccess: () => Promise.all([invalidateProjects(queryClient), invalidateResources(queryClient, slug)]),
  })
}

/** Takes classes or properties of one built-on ontology in as read-only copies (a class brings its superclasses). */
export function useTakeElements(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ source, uris }: { source: string; uris: string[] }) =>
      (await addReusedElements({ path: { slug, project: source }, body: { uris }, throwOnError: true })).data,
    onSuccess: () => invalidateResources(queryClient, slug),
  })
}

/** Removes a copy again; the server refuses while own entries still point to it (409 `resource.referenced` lists them). */
export function useRemoveReused(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ source, uri }: { source: string; uri: string }) => {
      await removeReusedElement({ path: { slug, project: source }, query: { uri }, throwOnError: true })
    },
    onSuccess: (_, { uri }) => invalidateResources(queryClient, slug, uri),
  })
}

/** Elements of one kind in use whose name or definition contains `query` (case-insensitive), at most `limit`. */
export function searchBuiltOn(
  elements: BuiltOnElement[],
  query: string,
  kind: ElementKind,
  lang: string,
  limit = 50
): BuiltOnElement[] {
  const needle = query.trim().toLocaleLowerCase(lang)
  const text = (map: LangMap) => pickLang(map, lang)?.text ?? ""
  return elements
    .filter(
      (e) =>
        e.kind === kind &&
        !e.deprecated &&
        `${text(e.label)} ${text(e.definition)}`.toLocaleLowerCase(lang).includes(needle)
    )
    .slice(0, limit)
}

/** The fields whose values may come from a built-on ontology, and what they point to. */
const FIELD_KINDS: Record<string, ElementKind> = {
  subClassOf: "class",
  domain: "class",
  range: "class",
  subPropertyOf: "property",
  equivalentClass: "class",
  equivalentProperty: "property",
}

/** Search of the built-on releases for a reference field of the edit form (D2): hits not taken yet; `take` takes one in first. */
export type ReuseSearch = {
  search: (field: string, query: string) => BuiltOnElement[]
  take: (element: BuiltOnElement) => Promise<unknown>
}

export function useReuseSearch(
  slug: string,
  builtOn: BuiltOn,
  taken: (uri: string) => boolean,
  lang: string
): ReuseSearch | undefined {
  const take = useTakeElements(slug)
  if (!builtOn.elements.length) return undefined
  return {
    search: (field, query) => {
      const kind = FIELD_KINDS[field]
      return kind && query.trim()
        ? searchBuiltOn(builtOn.elements, query, kind, lang, 10).filter((e) => !taken(e.uri))
        : []
    },
    take: (element) => take.mutateAsync({ source: element.from.project, uris: [element.uri] }),
  }
}
