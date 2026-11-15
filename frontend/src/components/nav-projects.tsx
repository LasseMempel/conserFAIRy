import { useTranslation } from "react-i18next"
import { Link, useParams } from "react-router-dom"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { LangText } from "@/components/values/lang-text"
import { useProjects } from "@/hooks/use-projects"

const SHOWN = 10

/** The caller's own projects (a membership in any role; public access and site-admin rights do not count), from the project list query. */
export function NavProjects() {
  const { t } = useTranslation()
  const { slug } = useParams()
  const projects = useProjects()
  const own = (projects.data ?? []).filter((project) => project.member)
  if (own.length === 0) return null
  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>{t("nav.myProjects")}</SidebarGroupLabel>
      <SidebarMenu>
        {own.slice(0, SHOWN).map((project) => (
          <SidebarMenuItem key={project.slug}>
            <SidebarMenuButton asChild isActive={project.slug === slug}>
              <Link to={`/p/${project.slug}`}>
                <LangText value={project.title} className="truncate" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
        {own.length > SHOWN && (
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link to="/">{t("nav.moreProjects", { count: own.length - SHOWN })}</Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </SidebarGroup>
  )
}
