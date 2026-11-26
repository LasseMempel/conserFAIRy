import { useTranslation } from "react-i18next"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const FILTERS = ["all", "violation", "warning", "none"] as const
export type Filter = (typeof FILTERS)[number]

/** Which records the table shows: by hints, and replaced ones on request (WP-163). */
export function RecordFilters({
  filter,
  onFilter,
  replaced,
  onReplaced,
}: {
  filter: Filter
  onFilter: (filter: Filter) => void
  replaced: boolean
  onReplaced: (replaced: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <div className="grid gap-1">
        <Label htmlFor="record-filter">{t("records.filter.label")}</Label>
        <Select value={filter} onValueChange={(next) => onFilter(next as Filter)}>
          <SelectTrigger id="record-filter" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((f) => (
              <SelectItem key={f} value={f}>
                {t(`records.filter.${f}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Label className="flex items-center gap-2 self-center text-sm font-normal">
        <Checkbox checked={replaced} onCheckedChange={(next) => onReplaced(next === true)} />
        {t("records.filter.replaced")}
      </Label>
    </>
  )
}
