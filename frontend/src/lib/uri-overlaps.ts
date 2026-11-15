import type { UriOverlapOut } from "@/api/app/types.gen"

/** The overlap warnings of an import report or a project write (WP-072); anything else in the list is ignored. */
export function overlapsOf(value: unknown): UriOverlapOut[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (item): item is UriOverlapOut =>
      Boolean(item) && typeof item === "object" && item.code === "uri_overlap" && typeof item.project === "string"
  )
}
