import { Outlet } from "react-router-dom"
import { AppFooter } from "@/components/app-footer"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarToggle, SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

export function AppLayout() {
  return (
    <div className="[--header-height:calc(--spacing(14))]">
      <SidebarProvider className="flex flex-col">
        <SiteHeader start={<SidebarToggle />} />
        <div className="flex flex-1">
          <AppSidebar />
          <SidebarInset>
            <Outlet />
            <AppFooter />
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  )
}
