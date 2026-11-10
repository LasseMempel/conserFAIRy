import { ClassBrowser } from "@/components/ontology/class-browser"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectClassesPage() {
  return <ClassBrowser project={useProjectContext()} />
}
