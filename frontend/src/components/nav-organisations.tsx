import { useTranslation } from "react-i18next"
import { Link, useMatch } from "react-router-dom"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { LangText } from "@/components/values/lang-text"
import { useMyOrganisations } from "@/hooks/use-organisations"

/** The organisations the caller belongs to (any role), all of them (organisations are few, Q156); shares the "Belongs to" query. */
export function NavOrganisations() {
  const { t } = useTranslation()
  const current = useMatch("/o/:segment")?.params.segment
  const organisations = useMyOrganisations().data ?? []
  if (organisations.length === 0) return null
  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>{t("nav.myOrganisations")}</SidebarGroupLabel>
      <SidebarMenu>
        {organisations.map((organisation) => (
          <SidebarMenuItem key={organisation.segment}>
            <SidebarMenuButton asChild isActive={organisation.segment === current}>
              <Link to={`/o/${organisation.segment}`}>
                <LangText value={organisation.name} className="truncate" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
