import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { isKind, oneOf, ORIGINS, STATUSES, VISIBILITIES } from "@/components/projects/project-labels"

/** Kind, who can see it and whether it is published, as one plain line (glossary); the mode `new` is not shown. */
export function ProjectMeta({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const { kind, origin, visibility, status } = project
  const parts = [
    isKind(kind) ? t(`projects.kinds.${kind}`) : kind,
    origin === "new" ? undefined : oneOf(ORIGINS, origin) ? t(`projects.origins.${origin}`) : origin,
    oneOf(VISIBILITIES, visibility) ? t(`projects.meta.${visibility}`) : visibility,
    oneOf(STATUSES, status) ? t(`projects.statuses.${status}`) : status,
  ]
  return <span>{parts.filter(Boolean).join(" · ")}</span>
}
