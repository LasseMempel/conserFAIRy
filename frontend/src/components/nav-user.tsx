import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChevronsUpDownIcon, BadgeCheckIcon, LogInIcon, LogOutIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { LanguageMenu } from "@/components/language-menu"
import { useSession, useLogout } from "@/hooks/use-session"
import { redirectToProvider, AUTH_CALLBACK_URL } from "@/lib/auth-client"

const BUTTON_CLASS = "data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"

function UserLine({ avatar, fallback, title, subtitle }: { avatar?: string; fallback: string; title: string; subtitle?: string }) {
  return (
    <>
      <Avatar className="h-8 w-8 rounded-lg">
        {avatar !== undefined && <AvatarImage src={avatar} alt={title} />}
        <AvatarFallback className="rounded-lg">{fallback}</AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{title}</span>
        {subtitle && <span className="truncate text-xs">{subtitle}</span>}
      </div>
    </>
  )
}

function UserMenu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className={BUTTON_CLASS}>
              {trigger}
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            {children}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

export function NavUser() {
  const { t } = useTranslation()
  const { user, isAuthenticated, isLoading } = useSession()
  const { logout } = useLogout()

  if (isLoading) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" className={BUTTON_CLASS}>
            <UserLine fallback="…" title={t("user.loading")} />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    )
  }

  if (!isAuthenticated || !user) {
    return (
      <UserMenu trigger={<UserLine fallback={t("user.orcidInitials")} title={t("user.signIn")} subtitle={t("user.withOrcid")} />}>
        <DropdownMenuItem onClick={() => redirectToProvider("orcid", AUTH_CALLBACK_URL)}>
          <LogInIcon />
          {t("user.signInWithOrcid")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <LanguageMenu />
      </UserMenu>
    )
  }

  // Without a public ORCID email the ORCID iD identifies the user in the menu (Q7).
  const name = user.name || user.orcid || ""
  const subtitle = user.email ?? user.orcid ?? undefined
  const line = <UserLine avatar={user.avatar ?? ""} fallback={name.charAt(0).toUpperCase()} title={name} subtitle={subtitle} />
  return (
    <UserMenu trigger={line}>
      <DropdownMenuLabel className="p-0 font-normal">
        <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">{line}</div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem>
          <BadgeCheckIcon />
          {t("user.account")}
        </DropdownMenuItem>
        <LanguageMenu />
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => void logout()}>
        <LogOutIcon />
        {t("user.logOut")}
      </DropdownMenuItem>
    </UserMenu>
  )
}
