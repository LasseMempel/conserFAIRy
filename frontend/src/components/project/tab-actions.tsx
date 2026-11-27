import type { ReactNode } from "react"
import { createPortal } from "react-dom"
import { useOutletContext } from "react-router-dom"

/** What `ProjectLayout` hands its tab pages besides the project: the slot right of the tabs (null until it is mounted). */
export type TabSlot = { tabActions?: HTMLElement | null }

/** A tab page's switch and actions, shown on the tab row (WP-237); inline where the page renders without the project layout. */
export function TabActions({ children }: { children: ReactNode }) {
  const slot = useOutletContext<TabSlot | undefined>()?.tabActions
  const row = <div className="flex flex-wrap items-center gap-2">{children}</div>
  if (slot === undefined) return row
  return slot && createPortal(row, slot)
}
