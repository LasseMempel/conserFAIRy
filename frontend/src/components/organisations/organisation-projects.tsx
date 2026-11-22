import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { OrganisationProjectOut } from "@/api/app/types.gen"
import { isKind } from "@/components/projects/project-labels"
import { LangText } from "@/components/values/lang-text"

/** The organisation's public projects: title (a link to the project) and its kind (ADR-0026 C9). */
export function OrganisationProjects({ projects }: { projects: OrganisationProjectOut[] }) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="organisation-projects-h" className="grid gap-2">
      <h2 id="organisation-projects-h" className="text-lg font-semibold">
        {t("organisations.projects")}
      </h2>
      {projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("organisations.projectsEmpty")}</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {projects.map((project) => (
            <li key={project.slug} className="flex flex-wrap items-baseline gap-x-2">
              <Link to={`/p/${project.slug}`} className="font-medium underline-offset-2 hover:underline">
                <LangText value={project.title} />
              </Link>
              {isKind(project.kind) && (
                <span className="text-xs text-muted-foreground">{t(`projects.kinds.${project.kind}`)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
