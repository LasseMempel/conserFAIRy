import { RecordList } from "@/components/records/record-list"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectRecordsPage() {
  return <RecordList project={useProjectContext()} />
}
