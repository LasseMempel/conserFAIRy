import { useParams } from "react-router-dom"
import { RecordEditor } from "@/components/records/record-editor"
import { useProjectContext } from "@/hooks/use-project-context"

/**
 * `/p/:slug/records/new[/<word>]` (`isNew`: a new record of that class form, WP-135) and `/p/:slug/records/<address>`; an
 * address is `<word>/<id>` (WP-148), so the rest of the path. The new routes never read `*`: App sits under the router's
 * catch-all, whose `*` would hold the whole path there. Keyed, so the editor starts fresh per record and class form.
 */
export function RecordPage({ isNew = false }: { isNew?: boolean }) {
  const params = useParams()
  const recordId = isNew ? undefined : params["*"] || undefined
  const key = recordId ?? `new:${params.word ?? ""}`
  return <RecordEditor key={key} project={useProjectContext()} recordId={recordId} word={params.word} />
}
