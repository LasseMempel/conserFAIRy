import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { isKind, oneOf, ORIGINS, STATUSES, VISIBILITIES } from "@/components/projects/project-labels"
import { LangText } from "@/components/values/lang-text"

/** Kind, who can see it and whether it is published, as one plain line (glossary); the mode `new` is not shown. An organisation
 * project ends with the organisation's name, linked to its page (WP-185). */
export function ProjectMeta({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const { kind, origin, visibility, status, organisation } = project
  const parts = [
    isKind(kind) ? t(`projects.kinds.${kind}`) : kind,
    origin === "new" ? undefined : oneOf(ORIGINS, origin) ? t(`projects.origins.${origin}`) : origin,
    oneOf(VISIBILITIES, visibility) ? t(`projects.meta.${visibility}`) : visibility,
    oneOf(STATUSES, status) ? t(`projects.statuses.${status}`) : status,
  ]
  return (
    <span>
      {parts.filter(Boolean).join(" · ")}
      {organisation && (
        <>
          {" · "}
          <Link to={`/o/${organisation.segment}`} className="underline underline-offset-2">
            <LangText value={organisation.name} />
          </Link>
        </>
      )}
    </span>
  )
}
