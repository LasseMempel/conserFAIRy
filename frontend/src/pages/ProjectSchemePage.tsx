import { SchemePanel } from "@/components/vocabulary/scheme-panel"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectSchemePage() {
  return <SchemePanel project={useProjectContext()} />
}
