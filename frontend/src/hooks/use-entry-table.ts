import { useState } from "react"
import type { SortState } from "@/components/resources/table/column-header"
import { shownRows, type ColumnTexts } from "@/lib/entry-table"

/** Search, sort and "only empty" of a table of classes or properties (WP-129), kept while the page is open; `shown` the rows it
 * leaves, in order. */
export function useEntryTable<R>(rows: R[], columns: ColumnTexts<R>, lang: string) {
  const [query, setQuery] = useState("")
  const [view, setView] = useState<SortState>({ sort: null, missing: null })
  const change = (patch: Partial<SortState>) => setView((current) => ({ ...current, ...patch }))
  return { query, setQuery, view, change, shown: shownRows(rows, columns, query, view, lang) }
}
