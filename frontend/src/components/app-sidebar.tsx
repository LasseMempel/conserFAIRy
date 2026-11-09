import * as React from "react"
import { useTranslation } from "react-i18next"

import { NavMain } from "@/components/nav-main"
import { NavProjects } from "@/components/nav-projects"
import { NavSecondary } from "@/components/nav-secondary"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Settings2Icon, LifeBuoyIcon, SendIcon, FrameIcon, PieChartIcon, MapIcon, BookType, NotepadText, TextSearch} from "lucide-react"
import logo from "@/assets/FAIRification_Tool.png"
import type en from "@/i18n/en.json"

/** Navigation entries hold keys of the `nav` i18n section; AppSidebar translates them. */
type NavKey = keyof typeof en.nav

const data: {
  navMain: { title: NavKey; url: string; icon: React.ReactNode; items: { title: NavKey; url: string }[] }[]
  navSecondary: { title: NavKey; url: string; icon: React.ReactNode }[]
  projects: { name: NavKey; url: string; icon: React.ReactNode }[]
} = {
  navMain: [
    {
      title: "terminologies",
      url: "#",
      icon: (
        <BookType
        />
      ),
      // isActive: true,
      items: [
        {
          title: "history",
          url: "#",
        },
        {
          title: "starred",
          url: "#",
        },
        {
          title: "settings",
          url: "#",
        },
      ],
    },
    {
      title: "documentation",
      url: "#",
      icon: (
        <NotepadText
        />
      ),
      items: [
        {
          title: "genesis",
          url: "#",
        },
        {
          title: "explorer",
          url: "#",
        },
        {
          title: "quantum",
          url: "#",
        },
      ],
    },
    {
      title: "query",
      url: "#",
      icon: (
        <TextSearch
        />
      ),
      items: [
        {
          title: "introduction",
          url: "#",
        },
        {
          title: "getStarted",
          url: "#",
        },
        {
          title: "tutorials",
          url: "#",
        },
        {
          title: "changelog",
          url: "#",
        },
      ],
    },
    {
      title: "settings",
      url: "#",
      icon: (
        <Settings2Icon
        />
      ),
      items: [
        {
          title: "general",
          url: "#",
        },
        {
          title: "team",
          url: "#",
        },
        {
          title: "billing",
          url: "#",
        },
        {
          title: "limits",
          url: "#",
        },
      ],
    },
  ],
  navSecondary: [
    {
      title: "support",
      url: "#",
      icon: (
        <LifeBuoyIcon
        />
      ),
    },
    {
      title: "feedback",
      url: "#",
      icon: (
        <SendIcon
        />
      ),
    },
  ],
  projects: [
    {
      name: "demoDesign",
      url: "#",
      icon: (
        <FrameIcon
        />
      ),
    },
    {
      name: "demoSales",
      url: "#",
      icon: (
        <PieChartIcon
        />
      ),
    },
    {
      name: "demoTravel",
      url: "#",
      icon: (
        <MapIcon
        />
      ),
    },
  ],
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { t } = useTranslation()
  const navMain = data.navMain.map((item) => ({
    ...item,
    title: t(`nav.${item.title}`),
    items: item.items.map((sub) => ({ ...sub, title: t(`nav.${sub.title}`) })),
  }))
  const navSecondary = data.navSecondary.map((item) => ({ ...item, title: t(`nav.${item.title}`) }))
  const projects = data.projects.map((item) => ({ ...item, name: t(`nav.${item.name}`) }))
  return (
    <Sidebar
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <a href="#">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg text-sidebar-primary-foreground">
                  <img src={logo} alt={t("app.logoAlt")} className="size-8" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{t("app.name")}</span>
                  <span className="truncate text-xs">{t("app.tagline")}</span>
                </div>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
        <NavProjects projects={projects} />
        <NavSecondary items={navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  )
}