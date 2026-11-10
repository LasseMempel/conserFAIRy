import { Outlet } from "react-router-dom"
import { AppTile, PublisherLogos } from "@/components/branding"

/** Sign-in pages: the app as a service tile, the page content, the publishers (NFDI4Objects style guide p. 25, 34). */
export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background p-4">
      <AppTile />
      <Outlet />
      <PublisherLogos />
    </div>
  )
}
