import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ProjectMeta } from "@/components/projects/project-meta"
import { LangText } from "@/components/values/lang-text"

/** Projects: title (UI language, fallback marked) with a plain meta line, and the caller's role. */
export function ProjectTable({ projects }: { projects: ProjectOut[] }) {
  const { t } = useTranslation()
  if (projects.length === 0) return <p className="text-sm text-muted-foreground">{t("projects.empty")}</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("projects.title")}</TableHead>
          <TableHead className="w-40">{t("projects.role")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map((project) => (
          <TableRow key={project.slug}>
            <TableCell className="grid gap-0.5 whitespace-normal">
              <Link to={`/p/${project.slug}`} className="font-medium underline-offset-2 hover:underline">
                <LangText value={project.title} />
              </Link>
              <span className="text-xs text-muted-foreground">
                <ProjectMeta project={project} />
              </span>
            </TableCell>
            <TableCell>{project.role ? t(`roles.${project.role}`) : t("common.none")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
