import { ConceptsView } from "@/components/vocabulary/concepts-view"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectConceptsPage() {
  return <ConceptsView project={useProjectContext()} />
}
