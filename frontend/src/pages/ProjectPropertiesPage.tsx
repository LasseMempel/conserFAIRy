import { PropertyBrowser } from "@/components/ontology/property-browser"
import { TermHint } from "@/components/ontology/term-hint"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectPropertiesPage() {
  return (
    <div className="grid gap-3">
      <TermHint term="properties" />
      <PropertyBrowser project={useProjectContext()} />
    </div>
  )
}
