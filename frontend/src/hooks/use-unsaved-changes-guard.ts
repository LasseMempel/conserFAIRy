import { useEffect, useRef } from "react"
import { useBlocker } from "react-router-dom"

/**
 * Asks before leaving a page with unsaved changes: every in-app navigation incl. browser back/forward (`useBlocker`, data router)
 * opens a dialog; closing or reloading the tab gets the browser's own prompt (`beforeunload`). `allow()` lets the next navigation
 * through (e.g. to the new URL right after saving a new record).
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  const allowed = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", beforeUnload)
    return () => window.removeEventListener("beforeunload", beforeUnload)
  }, [dirty])
  return { blocker, allow: () => { allowed.current = true } }
}
