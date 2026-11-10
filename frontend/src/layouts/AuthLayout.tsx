import { Outlet } from "react-router-dom"
import { AppFooter } from "@/components/app-footer"
import { AppTile } from "@/components/branding"
import { SiteHeader } from "@/components/site-header"

/** Sign-in pages: the same header and footer as the app (WP-073), the app as a service tile above the page content (N4O p. 34). */
export function AuthLayout() {
  return (
    <div className="flex min-h-svh flex-col bg-background [--header-height:calc(--spacing(14))]">
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center justify-center gap-8 p-4">
        <AppTile />
        <Outlet />
      </main>
      <AppFooter />
    </div>
  )
}
