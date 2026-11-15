import type { ReactNode } from "react"
import { PanelLeftIcon, SettingsIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { ModeToggle } from "@/components/mode-toggle"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useSidebar } from "@/components/ui/sidebar"
import { theme as buildTheme, type Theme } from "@/themes"

/** The shadcn sidebar open/close button (app pages only; needs the sidebar provider). */
export function SidebarToggle() {
  const { toggleSidebar } = useSidebar()
  const { t } = useTranslation()
  return (
    <>
      <Button
        className="h-8 w-8"
        variant="ghost"
        size="icon"
        onClick={toggleSidebar}
        aria-label={t("nav.toggleSidebar")}
      >
        <PanelLeftIcon />
      </Button>
      <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-auto" />
    </>
  )
}

/** Header frame (WP-073): host portal left, department and the color mode switch right; `start` holds page-level controls. */
export function SiteHeader({ start, current = buildTheme }: { start?: ReactNode; current?: Theme }) {
  const { host } = current
  return (
    <header className="sticky top-0 z-50 flex w-full items-center border-b bg-background">
      <div className="flex h-(--header-height) w-full items-center gap-2 px-4">
        {start}
        {host && (
          <a
            href={host.portal.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-sm font-bold underline-offset-4 hover:underline"
          >
            <SettingsIcon aria-hidden className="size-4" />
            {host.portal.name}
          </a>
        )}
        <div className="ml-auto flex items-center gap-3">
          {host && (
            <a
              href={host.department.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden rounded-sm text-sm underline-offset-4 hover:underline sm:inline"
            >
              {host.department.name}
            </a>
          )}
          <ModeToggle />
        </div>
      </div>
    </header>
  )
}
