import type { RecordOut } from "@/api/app/types.gen"

/** The list label of a record (backend D5), or "Record" + the start of its UUID when the label field is empty. */
export function recordTitle(
  record: Pick<RecordOut, "id" | "label">,
  t: (key: "records.untitled", o: { id: string }) => string
): string {
  return record.label ?? t("records.untitled", { id: record.id.slice(0, 8) })
}

/** Mirrors the backend `ADDRESS_PATTERN`: `<word>/<id>`. */
const ADDRESS = /^[a-z0-9-]{1,40}\/[A-Za-z0-9._~-]{1,200}$/

/** The record address `<word>/<id>` of a platform URI under `namespace` (a project's effective namespace), else null. */
export function addressUnder(namespace: string, uri: string): string | null {
  if (!namespace || !uri.startsWith(namespace)) return null
  const rest = uri.slice(namespace.length)
  return ADDRESS.test(rest) ? rest : null
}

/** Top-level record keys outside the class form's fields (backend `LINK_KEYS`, WP-140): the same thing, or a cautious, unchecked
 * link. */
export const LINK_KEYS = ["sameAs", "seeAlso"] as const
export type LinkKey = (typeof LINK_KEYS)[number]
