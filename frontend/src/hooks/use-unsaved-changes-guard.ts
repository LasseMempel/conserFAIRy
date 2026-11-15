import { useEffect, useRef } from "react"
import { useBlocker } from "react-router-dom"

/**
 * Asks before leaving a page with unsaved changes: every in-app navigation incl. browser back/forward (`useBlocker`, data router)
 * opens a dialog; closing or reloading the tab gets the browser's own prompt (`beforeunload`). `allow()` lets the next navigation
 * through (e.g. to the new URL right after saving a new record). `search`: a change of the query string counts as leaving too
 * (a panel opened by `?item=…`).
 */
export function useUnsavedChangesGuard(dirty: boolean, { search = false }: { search?: boolean } = {}) {
  const allowed = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !allowed.current &&
      (currentLocation.pathname !== nextLocation.pathname || (search && currentLocation.search !== nextLocation.search))
  )
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", beforeUnload)
    return () => window.removeEventListener("beforeunload", beforeUnload)
  }, [dirty])
  return {
    blocker,
    allow: () => {
      allowed.current = true
    },
  }
}
