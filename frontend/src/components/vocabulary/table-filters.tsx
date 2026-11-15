import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Status, TableView } from "@/lib/table-view"
import { labelOf, searchTree, type Tree } from "@/lib/tree"

type Change = (patch: Partial<TableView>) => void
const ALL = "all"

/** Only entries in use, no longer in use, or all. */
export function StatusFilter({ value, onChange }: { value: Status | null; onChange: Change }) {
  const { t } = useTranslation()
  return (
    <Select value={value ?? ALL} onValueChange={(next) => onChange({ status: next === ALL ? null : (next as Status) })}>
      <SelectTrigger size="sm" aria-label={t("resources.status")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("resources.table.allStatus")}</SelectItem>
        <SelectItem value="active">{t("resources.active")}</SelectItem>
        <SelectItem value="deprecated">{t("resources.deprecated")}</SelectItem>
      </SelectContent>
    </Select>
  )
}

/** Only the entries below one term, found by its label in the tree (like the reference search of the edit form). */
export function BranchFilter({ value, tree, onChange }: { value: string | null; tree?: Tree; onChange: Change }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const hits = searchTree(tree, query)
  const choose = (under: string | null) => {
    onChange({ under })
    setOpen(false)
    setQuery("")
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label={t("resources.table.branchFilter")}>
          {t("resources.table.branch")}:{" "}
          {value ? (tree ? labelOf(tree, value) : value) : t("resources.table.anyBranch")}
          <ChevronDownIcon aria-hidden className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid gap-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("resources.table.findBranch")}
          aria-label={t("resources.table.findBranch")}
        />
        {query.trim() && hits.length === 0 && (
          <p className="text-xs text-muted-foreground">{t("resources.form.noMatches")}</p>
        )}
        {hits.length > 0 && (
          <ul className="grid gap-0.5">
            {hits.map((id) => (
              <li key={id}>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-auto w-full justify-start text-left whitespace-normal"
                  onClick={() => choose(id)}
                >
                  {labelOf(tree!, id)}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {value && (
          <Button type="button" size="sm" variant="outline" onClick={() => choose(null)}>
            {t("resources.table.allBranches")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

/** A second language shown next to every language-text column, for translating (ADR-0012). */
export function CompareFilter({
  value,
  languages,
  lang,
  onChange,
}: {
  value: string | null
  languages: string[]
  lang: string
  onChange: Change
}) {
  const { t } = useTranslation()
  const others = languages.filter((tag) => tag !== lang)
  if (!others.length) return null
  return (
    <Select
      value={value && others.includes(value) ? value : ALL}
      onValueChange={(next) => onChange({ compare: next === ALL ? null : next })}
    >
      <SelectTrigger size="sm" aria-label={t("resources.table.compare")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("resources.table.noCompare")}</SelectItem>
        {others.map((tag) => (
          <SelectItem key={tag} value={tag}>
            {t("resources.table.compareWith", { lang: tag })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
