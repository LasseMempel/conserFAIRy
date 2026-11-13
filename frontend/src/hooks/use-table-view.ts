import { useState } from "react"
import { readTableView, writeTableView, type TableView } from "@/lib/table-view"

/** The concept table's view of one project, remembered in this browser (WP-032 D2); `change` merges and stores a partial view. */
export function useTableView(slug: string): [TableView, (patch: Partial<TableView>) => void] {
  const [view, setView] = useState<TableView>(() => readTableView(slug))
  const change = (patch: Partial<TableView>) => {
    const next = { ...view, ...patch }
    setView(next)
    writeTableView(slug, next)
  }
  return [view, change]
}
