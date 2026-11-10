import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectFormPage() {
  return <ProfileDesigner project={useProjectContext()} />
}
