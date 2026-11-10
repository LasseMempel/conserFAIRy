import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { Badge } from "@/components/ui/badge"
import { isKind, oneOf, ORIGINS, STATUSES, VISIBILITIES } from "@/components/projects/project-labels"

/** Kind, mode, visibility and status of a project as small labels (unknown values shown as they are). */
export function ProjectBadges({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const { kind, origin, visibility, status } = project
  return (
    <span className="flex flex-wrap gap-1">
      <Badge>{isKind(kind) ? t(`projects.kinds.${kind}`) : kind}</Badge>
      <Badge variant="outline">{oneOf(ORIGINS, origin) ? t(`projects.origins.${origin}`) : origin}</Badge>
      <Badge variant="outline">{oneOf(VISIBILITIES, visibility) ? t(`projects.${visibility}`) : visibility}</Badge>
      <Badge variant="secondary">{oneOf(STATUSES, status) ? t(`projects.statuses.${status}`) : status}</Badge>
    </span>
  )
}
