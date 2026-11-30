import { useParams, useSearchParams } from "react-router-dom"
import { RecordEditor } from "@/components/records/record-editor"
import { useProjectContext } from "@/hooks/use-project-context"

/**
 * `/p/:slug/records/new[?class=<IRI>]` (`isNew`: a new record of that class form, WP-135, ADR-0031 § 3; without `class` the list
 * of pages, WP-172 D1) and
 * `/p/:slug/records/<notation>`. Keyed, so the editor starts fresh per record and class form.
 */
export function RecordPage({ isNew = false }: { isNew?: boolean }) {
  const params = useParams()
  const cls = useSearchParams()[0].get("class")
  const recordId = isNew ? undefined : params.recordId
  const key = recordId ?? `new:${cls ?? ""}`
  return <RecordEditor key={key} project={useProjectContext()} recordId={recordId} cls={isNew ? cls : null} />
}
