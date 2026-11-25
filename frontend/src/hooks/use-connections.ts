import { useQuery, type QueryClient } from "@tanstack/react-query"
import { recordConnectionsOptions, resourceConnectionsOptions } from "@/api/app/@tanstack/react-query.gen"
import type { EntryTarget } from "@/lib/export-urls"

/** The entry whose connections are listed: a record by its address, or a term, class or property by its local id. */
export type ConnectionsTarget = EntryTarget

const OPERATIONS = ["recordConnections", "resourceConnections"]

/**
 * Entries of other readable projects that link to this one, grouped by relation (WP-140, ADR-0028 § 12). Read-only; empty groups
 * mean nothing links to it.
 */
export function useConnections(slug: string, entry: ConnectionsTarget) {
  const record = "record" in entry ? entry.record : null
  const resource = "resource" in entry ? entry.resource : null
  const ofRecord = useQuery({
    ...recordConnectionsOptions({ path: { slug, record_id: record ?? "" } }),
    enabled: record !== null,
  })
  const ofResource = useQuery({
    ...resourceConnectionsOptions({ path: { slug }, query: { local_id: resource ?? "" } }),
    enabled: resource !== null,
  })
  return record !== null ? ofRecord : ofResource
}

/**
 * Refetch the connections of every entry: a saved record may have picked (or dropped) records, terms and classes of any project
 * as its targets (WP-162).
 */
export function invalidateConnections(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => OPERATIONS.includes((query.queryKey[0] as { _id?: string } | undefined)?._id ?? ""),
  })
}
