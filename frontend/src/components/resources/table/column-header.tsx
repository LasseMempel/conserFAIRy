import { useTranslation } from "react-i18next"
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, FilterIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { TableHead } from "@/components/ui/table"

/** The sort and "only empty" state a header reads and changes (the vocabulary's `TableView` is one, WP-129 D2). */
export type SortState = { sort: string | null; missing: string | null }

type Props = {
  label: string
  /** The column's sort key, or null when it cannot be sorted (for terms: derived columns, status). */
  sortKey: string | null
  /** The column can be filtered to empty values. */
  missingKey: string | null
  view: SortState
  onChange: (patch: Partial<SortState>) => void
  /** Hides the column; absent for the fixed term column. */
  onHide?: () => void
}

/** A column header with its menu (WP-032 D1): sort A–Z / Z–A, "show only empty", hide — only what the table can do for the column
 * (the API for terms, the browser for classes and properties). */
export function ColumnHeader({ label, sortKey, missingKey, view, onChange, onHide }: Props) {
  const { t } = useTranslation()
  const sorted = sortKey && view.sort === sortKey ? "asc" : sortKey && view.sort === `-${sortKey}` ? "desc" : null
  const onlyEmpty = missingKey !== null && view.missing === missingKey
  if (!sortKey && !missingKey && !onHide) return <TableHead>{label}</TableHead>
  return (
    <TableHead aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 h-8"
            aria-label={t("resources.table.columnMenu", { label })}
          >
            {label}
            {sorted === "asc" && <ArrowUpIcon aria-hidden />}
            {sorted === "desc" && <ArrowDownIcon aria-hidden />}
            {onlyEmpty && <FilterIcon aria-hidden />}
            <ChevronDownIcon aria-hidden className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {sortKey && (
            <>
              <DropdownMenuItem onSelect={() => onChange({ sort: sortKey })}>
                {t("resources.table.sortAsc")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onChange({ sort: `-${sortKey}` })}>
                {t("resources.table.sortDesc")}
              </DropdownMenuItem>
            </>
          )}
          {missingKey && (
            <DropdownMenuCheckboxItem
              checked={onlyEmpty}
              onCheckedChange={(on) => onChange({ missing: on ? missingKey : null })}
            >
              {t("resources.table.onlyEmpty")}
            </DropdownMenuCheckboxItem>
          )}
          {onHide && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onHide}>{t("resources.table.hide")}</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </TableHead>
  )
}
