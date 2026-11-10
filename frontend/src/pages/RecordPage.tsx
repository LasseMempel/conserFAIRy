import { useParams } from "react-router-dom"
import { RecordEditor } from "@/components/records/record-editor"
import { useProjectContext } from "@/hooks/use-project-context"

/** `/p/:slug/records/new` and `/p/:slug/records/:recordId`. */
export function RecordPage() {
  const { recordId } = useParams()
  return <RecordEditor project={useProjectContext()} recordId={recordId} />
}
