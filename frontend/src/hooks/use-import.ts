import { useMutation, useQueryClient } from "@tanstack/react-query"
import { getProjectQueryKey, listReleasesQueryKey } from "@/api/app/@tanstack/react-query.gen"
import { importEdition, importOntology, importProfile, importVocabulary } from "@/api/app/sdk.gen"
import type { ImportOut } from "@/api/app/types.gen"
import { invalidateProjects } from "@/hooks/use-projects"

export type ImportKind = "vocabulary" | "ontology" | "profile"
export type ImportMode = "frozen" | "continued" | "reused"
/** Continued vocabularies and data models: keep the file's addresses or move own entries to conserFAIRy addresses (WP-219). */
export type ImportAddresses = "file" | "conserfairy"

export type ImportRequest = {
  kind: ImportKind
  file: File
  slug: string
  visibility: "private" | "public"
  /** Segment of one of the caller's organisations; empty = personal. */
  organisation?: string
  mode: ImportMode
  namespace?: string
  addresses?: ImportAddresses
  /** Vocabularies moved to conserFAIRy addresses: keep the file's codes or use the new notations as codes too (WP-225). */
  codes?: ImportAddresses
  dryRun: boolean
}

async function send(request: ImportRequest): Promise<ImportOut> {
  const common = {
    file: request.file,
    slug: request.slug,
    organisation: request.organisation || undefined,
    visibility: request.visibility,
    dry_run: request.dryRun,
  }
  const namespace = request.namespace?.trim() || undefined
  const addresses = request.addresses
  if (request.kind === "ontology") {
    return (await importOntology({ body: { ...common, mode: request.mode, namespace, addresses }, throwOnError: true }))
      .data
  }
  if (request.mode === "reused") throw new Error(`mode reused is not offered for ${request.kind}`)
  if (request.kind === "vocabulary") {
    return (
      await importVocabulary({
        body: { ...common, mode: request.mode, namespace, addresses, codes: request.codes },
        throwOnError: true,
      })
    ).data
  }
  return (await importProfile({ body: { ...common, mode: request.mode }, throwOnError: true })).data
}

/** File import (WP-014/015/016): a dry run returns the report only; a real import creates the project (ADR-0020). */
export function useImport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: (result) => {
      if (result.project) return invalidateProjects(queryClient)
    },
  })
}

/** A newer edition of a frozen vocabulary or ontology (WP-098): a dry run reports what changes; a real one adds a release. */
export function useEdition(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (request: { file: File; version?: string; dryRun: boolean }) =>
      (
        await importEdition({
          path: { slug },
          body: { file: request.file, version: request.version?.trim() || undefined, dry_run: request.dryRun },
          throwOnError: true,
        })
      ).data,
    onSuccess: (_, request) => {
      if (request.dryRun) return
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: listReleasesQueryKey({ path: { slug } }) }),
        queryClient.invalidateQueries({ queryKey: getProjectQueryKey({ path: { slug } }) }),
      ])
    },
  })
}
