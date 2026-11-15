import { useMemo } from "react"
import { CLASS, useAllResources } from "@/hooks/use-resources"
import type { BuiltOn } from "@/hooks/use-reuse"
import { CRM_TYPE, termClassesOf, termRoot } from "@/lib/value-types"

/** The term classes of an ontology (ADR-0029 § 4) and the superclass a new one gets; `enabled` false outside ontologies. */
export type TermClasses = { terms: ReadonlySet<string>; root: string }

export function useTermClasses(slug: string, builtOn: BuiltOn, enabled: boolean): TermClasses | undefined {
  const classes = useAllResources(slug, CLASS, enabled)
  const items = classes.data?.items
  const buildsOnCrm = builtOn.elements.some((element) => element.uri === CRM_TYPE)
  return useMemo(
    () => (enabled ? { terms: termClassesOf(items ?? []), root: termRoot(buildsOnCrm) } : undefined),
    [enabled, items, buildsOnCrm],
  )
}
