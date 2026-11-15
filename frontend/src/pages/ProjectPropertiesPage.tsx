import { PropertyTable } from "@/components/ontology/property-table"
import { TermHint } from "@/components/ontology/term-hint"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectPropertiesPage() {
  return (
    <div className="grid gap-3">
      <TermHint term="properties" />
      <PropertyTable project={useProjectContext()} />
    </div>
  )
}
