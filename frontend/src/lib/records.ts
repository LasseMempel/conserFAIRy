import type { RecordOut } from "@/api/app/types.gen"

/** The list label of a record (backend D5), or "Record" + its notation when it has none (a record without class form). */
export function recordTitle(
  record: Pick<RecordOut, "id" | "label">,
  t: (key: "records.untitled", o: { id: string }) => string
): string {
  return record.label ?? t("records.untitled", { id: record.id })
}

/** Mirrors the backend `NOTATION_PATTERN` (ADR-0002, ADR-0031): a record's notation. */
const NOTATION = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/

/** The notation of a record's platform URI under `namespace` (a project's effective namespace), else null. */
export function notationUnder(namespace: string, uri: string): string | null {
  if (!namespace || !uri.startsWith(namespace)) return null
  const rest = uri.slice(namespace.length)
  return NOTATION.test(rest) ? rest : null
}

/** Top-level record keys outside the class form's fields (backend `LINK_KEYS`, WP-140): the same thing, or a cautious, unchecked
 * link. */
export const LINK_KEYS = ["sameAs", "seeAlso"] as const
export type LinkKey = (typeof LINK_KEYS)[number]
