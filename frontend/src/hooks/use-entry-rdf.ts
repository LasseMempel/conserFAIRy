import { useQuery } from "@tanstack/react-query"
import { entryRdfOptions, recordRdfOptions } from "@/api/app/@tanstack/react-query.gen"
import type { EntryTarget } from "@/lib/export-urls"

/** The Turtle of one entry as it is now (WP-212), as text; fetched each time it is shown (it changes with every save). */
export function useEntryRdf(slug: string, entry: EntryTarget) {
  const options =
    "record" in entry
      ? recordRdfOptions({ path: { slug, record_id: entry.record }, query: { format: "ttl" }, parseAs: "text" })
      : entryRdfOptions({ path: { slug }, query: { id: entry.resource, format: "ttl" }, parseAs: "text" })
  const query = useQuery({ ...(options as ReturnType<typeof entryRdfOptions>), staleTime: 0 })
  return { ...query, text: typeof query.data === "string" ? query.data : "" }
}
