import { useEffect, useRef } from "react"
import { useOptionalSidebar } from "@/components/ui/sidebar"
import { useView } from "@/hooks/use-view"

/** Whether a graph's side panel is open (WP-235 D1: closed first), remembered per browser and graph (`view`: its view kind). */
export function usePanelOpen(view: string): [boolean, (open: boolean) => void] {
  const [state, setState] = useView("panel", view)
  return [state === "open", (open) => setState(open ? "open" : "closed")]
}

/**
 * While `active`, the app sidebar is closed and comes back afterwards, only if it was open (WP-235 D2); neither change writes the
 * sidebar's cookie, so a reload or another page shows it as before. The header toggle keeps working meanwhile. Outside the app
 * layout (no sidebar) nothing happens.
 */
export function useSidebarHold(active: boolean) {
  const sidebar = useOptionalSidebar()
  const latest = useRef(sidebar)
  useEffect(() => {
    latest.current = sidebar
  })
  useEffect(() => {
    const current = latest.current
    if (!active || !current?.open || current.isMobile) return
    current.setOpen(false, false)
    return () => latest.current?.setOpen(true, false)
  }, [active])
}
