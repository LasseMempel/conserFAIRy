import { useTranslation } from "react-i18next"
import { Link, useLocation } from "react-router-dom"
import { BookTypeIcon, FolderIcon, LayersIcon, NetworkIcon, NotepadTextIcon, UploadIcon } from "lucide-react"
import { SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import type { Kind } from "@/hooks/use-projects"
import { useSession } from "@/hooks/use-session"

const KIND_ICONS: Record<Kind, React.ReactNode> = {
  vocabulary: <BookTypeIcon />,
  ontology: <NetworkIcon />,
  profile: <LayersIcon />,
  documentation: <NotepadTextIcon />,
}

/** Main navigation: all projects, projects by kind, and the three-file setup for logged-in users. */
export function NavMain() {
  const { t } = useTranslation()
  const { pathname, search } = useLocation()
  const { isAuthenticated } = useSession()
  const current = pathname + search
  return (
    <SidebarGroup>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton asChild isActive={current === "/"} tooltip={t("nav.allProjects")}>
            <Link to="/"><FolderIcon /><span>{t("nav.allProjects")}</span></Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
        {(Object.keys(KIND_ICONS) as Kind[]).map((kind) => (
          <SidebarMenuItem key={kind}>
            <SidebarMenuButton asChild isActive={current === `/?kind=${kind}`} tooltip={t(`projects.kindsPlural.${kind}`)}>
              <Link to={`/?kind=${kind}`}>{KIND_ICONS[kind]}<span>{t(`projects.kindsPlural.${kind}`)}</span></Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
        {isAuthenticated && (
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={pathname === "/setup"} tooltip={t("setup.trigger")}>
              <Link to="/setup"><UploadIcon /><span>{t("setup.trigger")}</span></Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </SidebarGroup>
  )
}
