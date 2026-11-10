import { useEffect } from "react"

/**
 * Asks before leaving a page with unsaved changes: closing or reloading the tab (`beforeunload`) and in-app links (the app uses
 * `BrowserRouter`, which has no navigation blocker). Browser back/forward is not intercepted.
 */
export function useUnsavedChanges(dirty: boolean, message: string) {
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    const click = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]")
      if (!link || link.getAttribute("target") === "_blank" || link.hasAttribute("download")) return
      if (!window.confirm(message)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", beforeUnload)
    document.addEventListener("click", click, true)
    return () => {
      window.removeEventListener("beforeunload", beforeUnload)
      document.removeEventListener("click", click, true)
    }
  }, [dirty, message])
}
