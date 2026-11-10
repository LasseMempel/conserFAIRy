import { PropertyTable } from "@/components/ontology/property-table"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectPropertiesPage() {
  return <PropertyTable project={useProjectContext()} />
}
