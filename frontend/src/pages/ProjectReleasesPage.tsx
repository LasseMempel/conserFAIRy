import { ReleaseList } from "@/components/project/release-list"
import { useProjectContext } from "@/hooks/use-project-context"

export function ProjectReleasesPage() {
  return <ReleaseList slug={useProjectContext().slug} />
}
