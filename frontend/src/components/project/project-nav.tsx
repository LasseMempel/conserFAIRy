import { useTranslation } from "react-i18next"
import { NavLink } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { isKind } from "@/components/projects/project-labels"
import { TABS_BY_KIND, tabPath } from "@/components/project/project-tabs"
import { cn } from "@/lib/utils"

/** The tab bar of a project page; tabs are routes, so they can be linked and reloaded. `actionsRef` receives the slot on the right
 * where a tab shows its switch and actions (`TabActions`, WP-237). */
export function ProjectNav({
  project,
  actionsRef,
}: {
  project: ProjectOut
  actionsRef?: (element: HTMLElement | null) => void
}) {
  const { t } = useTranslation()
  const tabs = isKind(project.kind) ? TABS_BY_KIND[project.kind] : TABS_BY_KIND.vocabulary.slice(0, 1)
  return (
    <div className="flex flex-wrap items-end justify-between gap-2 border-b">
      <nav aria-label={t("project.tabs")} className="flex gap-1">
        {tabs.map((tab) => (
          <NavLink
            key={tab}
            to={tabPath(project.slug, tab, project.kind)}
            end={tab === "overview"}
            className={({ isActive }) =>
              cn(
                "-mb-px border-b-2 px-3 py-2 text-sm",
                isActive
                  ? "border-primary font-medium"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )
            }
          >
            {t(`project.tab.${tab}`)}
          </NavLink>
        ))}
      </nav>
      <div ref={actionsRef} className="pb-1" />
    </div>
  )
}
