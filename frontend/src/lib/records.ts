import type { RecordOut } from "@/api/app/types.gen"

/** The list label of a record (backend D5), or "Record" + the start of its UUID when the label field is empty. */
export function recordTitle(
  record: Pick<RecordOut, "id" | "label">,
  t: (key: "records.untitled", o: { id: string }) => string
): string {
  return record.label ?? t("records.untitled", { id: record.id.slice(0, 8) })
}
