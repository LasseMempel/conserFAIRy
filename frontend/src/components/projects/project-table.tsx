import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ProjectBadges } from "@/components/projects/project-badges"
import { LangText } from "@/components/values/lang-text"

/** Projects with title (UI language, fallback marked), slug, labels and the caller's role. */
export function ProjectTable({ projects }: { projects: ProjectOut[] }) {
  const { t } = useTranslation()
  if (projects.length === 0) return <p className="text-sm text-muted-foreground">{t("projects.empty")}</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("projects.title")}</TableHead>
          <TableHead>{t("projects.slug")}</TableHead>
          <TableHead>{t("projects.properties")}</TableHead>
          <TableHead>{t("projects.role")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map((project) => (
          <TableRow key={project.slug}>
            <TableCell>
              <Link to={`/p/${project.slug}`} className="font-medium underline-offset-2 hover:underline">
                <LangText value={project.title} />
              </Link>
            </TableCell>
            <TableCell className="font-mono text-xs">{project.slug}</TableCell>
            <TableCell><ProjectBadges project={project} /></TableCell>
            <TableCell>{project.role ? t(`roles.${project.role}`) : t("common.none")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
