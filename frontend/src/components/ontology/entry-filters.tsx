import { useId } from "react"
import { useTranslation } from "react-i18next"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import type { OntologyFilters } from "@/hooks/use-ontology-filters"

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(on) => onChange(on === true)} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

/** "Show entries no longer in use" and, where the ontology builds on another one and `foreign` asks for it, "Show classes of the
 * data models this builds on" (WP-128). */
export function EntryFilters({ filters, foreign = false }: { filters: OntologyFilters; foreign?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <Toggle
        label={t("ontology.filters.deprecated")}
        checked={filters.options.deprecated}
        onChange={filters.setDeprecated}
      />
      {foreign && filters.buildsOn && (
        <Toggle label={t("ontology.filters.foreign")} checked={filters.options.foreign} onChange={filters.setForeign} />
      )}
    </div>
  )
}
