import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useSidebar } from "@/components/ui/sidebar"
import { PanelLeftIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { BackendStatus } from "@/components/backend-status"

export function SiteHeader() {
  const { toggleSidebar } = useSidebar()
  const { t } = useTranslation()

  return (
    <header className="sticky top-0 z-50 flex w-full items-center border-b bg-background">
      <div className="flex h-(--header-height) w-full items-center gap-2 px-4">
        <Button className="h-8 w-8" variant="ghost" size="icon" onClick={toggleSidebar} aria-label={t("nav.toggleSidebar")}>
          <PanelLeftIcon />
        </Button>
        <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-auto" />
        <span className="text-sm font-medium">{t("app.name")}</span>
        <div className="ml-auto">
          <BackendStatus />
        </div>
      </div>
    </header>
  )
}
