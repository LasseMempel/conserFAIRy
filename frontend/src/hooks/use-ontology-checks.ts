import { useQuery } from "@tanstack/react-query"
import { ontologyChecksOptions } from "@/api/app/@tanstack/react-query.gen"
import type { OntologyCheckItem } from "@/api/app/types.gen"

export type CheckCode = OntologyCheckItem["code"]

/** What the hints need: the code per entry and their number; none while loading, on errors or when the checks are off. */
export type OntologyChecks = { codeOf: (localId: string) => CheckCode | undefined; count: number }

const NONE: OntologyChecks = { codeOf: () => undefined, count: 0 }

/**
 * Hints for an ontology built on CIDOC CRM (WP-144, ADR-0029 § 7): warnings only, never blocking. ETag-cached by the backend and
 * refetched with the resource lists (`invalidateResources`); `enabled` false outside ontologies.
 */
export function useOntologyChecks(slug: string, enabled = true): OntologyChecks {
  const query = useQuery({
    ...ontologyChecksOptions({ path: { slug } }),
    enabled,
    select: (data): OntologyChecks => {
      if (!data.active) return NONE
      const codes = new Map(data.items.map((item) => [item.local_id, item.code]))
      return { codeOf: (localId) => codes.get(localId), count: codes.size }
    },
  })
  return query.data ?? NONE
}
