import { useParams } from "react-router-dom"
import { RecordEditor } from "@/components/records/record-editor"
import { useProjectContext } from "@/hooks/use-project-context"

/** `/p/:slug/records/new` and `/p/:slug/records/<address>`; an address is `<word>/<id>` (WP-148), so the rest of the path. */
export function RecordPage() {
  const recordId = useParams()["*"] || undefined
  return <RecordEditor project={useProjectContext()} recordId={recordId} />
}
