import { useEffect, useRef, type ReactNode } from "react"
import { TableRow } from "@/components/ui/table"

/** A table row that shows whether its entry is selected and scrolls into view when it becomes selected (a click on a node of the
 * graph beside it, WP-129). */
export function SelectableRow({ selected, children }: { selected: boolean; children: ReactNode }) {
  const ref = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: "nearest" })
  }, [selected])
  return (
    <TableRow ref={ref} aria-selected={selected} data-state={selected ? "selected" : undefined}>
      {children}
    </TableRow>
  )
}
