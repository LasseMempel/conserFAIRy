import { ClassBrowser } from "@/components/ontology/class-browser"
import { TermHint } from "@/components/ontology/term-hint"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectClassesPage() {
  return (
    <div className="grid gap-3">
      <TermHint term="classes" />
      <ClassBrowser project={useProjectContext()} />
    </div>
  )
}
