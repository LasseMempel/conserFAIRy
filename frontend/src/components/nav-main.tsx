import { useTranslation } from "react-i18next"
import { Link, useLocation } from "react-router-dom"
import { BookTypeIcon, FolderIcon, LayersIcon, NetworkIcon, NotepadTextIcon } from "lucide-react"
import { SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { KINDS, type Kind } from "@/hooks/use-projects"

const KIND_ICONS: Record<Kind, React.ReactNode> = {
  vocabulary: <BookTypeIcon />,
  ontology: <NetworkIcon />,
  profile: <LayersIcon />,
  documentation: <NotepadTextIcon />,
}

/** Main navigation: all projects and projects by kind (setup and imports live in the project list's import menu). */
export function NavMain() {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const current = pathname + search
  return (
    <SidebarGroup>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton asChild isActive={current === "/"} tooltip={t("nav.allProjects")}>
            <Link to="/">
              <FolderIcon />
              <span>{t("nav.allProjects")}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
        {KINDS.map((kind) => (
          <SidebarMenuItem key={kind}>
            <SidebarMenuButton
              asChild
              isActive={current === `/?kind=${kind}`}
              tooltip={t(`projects.kindsPlural.${kind}`)}
            >
              <Link to={`/?kind=${kind}`}>
                {KIND_ICONS[kind]}
                <span>{t(`projects.kindsPlural.${kind}`)}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
