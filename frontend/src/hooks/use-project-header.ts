import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { updateOntologyHeader, updateScheme } from "@/api/app/sdk.gen"
import { getOntologyHeaderOptions, getSchemeOptions } from "@/api/app/@tanstack/react-query.gen"
import type { OntologyHeaderOut, ProjectOut, SchemeOut } from "@/api/app/types.gen"
import { invalidateProjects } from "@/hooks/use-projects"

/** The description of a whole vocabulary (`skos:ConceptScheme`) or data model (`owl:Ontology`), with the revision it was read at. */
export type HeaderOut = SchemeOut | OntologyHeaderOut
type HeaderProject = Pick<ProjectOut, "slug" | "kind">

/** The registry type whose properties the header has. */
export function headerType(project: Pick<ProjectOut, "kind">): string {
  return project.kind === "ontology" ? "owl:Ontology" : "skos:ConceptScheme"
}

function queryOptions(project: HeaderProject) {
  const options = { path: { slug: project.slug } }
  return project.kind === "ontology" ? getOntologyHeaderOptions(options) : getSchemeOptions(options)
}

export function useProjectHeader(project: HeaderProject) {
  return useQuery<HeaderOut>(queryOptions(project) as never)
}

/** Replaces the header based on the revision it was read at (ADR-0024); 409 `header.stale` carries the `current` header.
 * Title, description and license are project columns: the project header and lists are refetched. */
export function useUpdateProjectHeader(project: HeaderProject) {
  const queryClient = useQueryClient()
  const refetch = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryOptions(project).queryKey }),
      invalidateProjects(queryClient),
    ])
  return useMutation({
    mutationFn: async ({ data, revision }: { data: Record<string, unknown>; revision: number }): Promise<HeaderOut> => {
      const options = { path: { slug: project.slug }, body: { data, revision } as never, throwOnError: true as const }
      return (project.kind === "ontology" ? await updateOntologyHeader(options) : await updateScheme(options)).data
    },
    onSuccess: refetch,
    onError: (error) => {
      if (staleHeader(error)) return refetch()
    },
  })
}

/** The newer header a stale save met (409 `header.stale`), or null. */
export function staleHeader(error: unknown): HeaderOut | null {
  if (!error || typeof error !== "object" || !("current" in error)) return null
  const current = (error as { current?: unknown }).current
  return current && typeof current === "object" && "revision" in current && "data" in current
    ? (current as HeaderOut)
    : null
}
