import { HeaderPanel } from "@/components/project/header-panel"
import { useProjectContext } from "@/hooks/use-project-context"

/** "About this vocabulary" and "About this data model" tabs. */
export function ProjectHeaderPage() {
  return <HeaderPanel project={useProjectContext()} />
}
