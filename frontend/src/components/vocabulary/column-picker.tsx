import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Columns3Icon } from "lucide-react"
import type { PropertyOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { pickableColumns, STATUS_COLUMN } from "@/lib/table-view"

type Props = { properties: PropertyOut[]; shown: string[]; onChange: (columns: string[]) => void }
type Option = { name: string; label: string; group: string }

/** The plain name of a registry group (`skos` → "Terms and notes"); a group without a label yet shows its name. */
function useGroupLabel(): (group: string) => string {
  const { t, i18n } = useTranslation()
  return (group) =>
    i18n.exists(`resources.table.groups.${group}`)
      ? (t(`resources.table.groups.${group}` as never) as unknown as string)
      : group
}

/** Shows or hides table columns: every column the registry offers, grouped by its registry group, with a search (WP-032 D1). */
export function ColumnPicker({ properties, shown, onChange }: Props) {
  const { t } = useTranslation()
  const label = usePropertyLabel()
  const groupLabel = useGroupLabel()
  const [query, setQuery] = useState("")
  const options: Option[] = [
    ...pickableColumns(properties).map((p) => ({ name: p.name, label: label(p.name), group: groupLabel(p.group) })),
    { name: STATUS_COLUMN, label: t("resources.status"), group: t("resources.table.groups.other") },
  ]
  const needle = query.trim().toLowerCase()
  const hits = options.filter((option) => !needle || option.label.toLowerCase().includes(needle))
  const groups = [...new Set(hits.map((option) => option.group))]
  const toggle = (name: string, on: boolean) =>
    onChange(on ? [...shown, name] : shown.filter((column) => column !== name))
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <Columns3Icon />
          {t("resources.table.columns")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid max-h-96 gap-2 overflow-y-auto">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("resources.table.findColumn")}
          aria-label={t("resources.table.findColumn")}
        />
        {groups.map((group) => (
          <fieldset key={group} className="grid gap-1">
            <legend className="mb-1 text-xs font-medium text-muted-foreground uppercase">{group}</legend>
            {hits
              .filter((option) => option.group === group)
              .map((option) => (
                <Label key={option.name} className="font-normal">
                  <Checkbox
                    checked={shown.includes(option.name)}
                    onCheckedChange={(on) => toggle(option.name, on === true)}
                  />
                  {option.label}
                </Label>
              ))}
          </fieldset>
        ))}
      </PopoverContent>
    </Popover>
  )
}
