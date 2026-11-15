import { useId } from "react"
import { useTranslation } from "react-i18next"
import type { Obligation } from "@/components/record-form/schema"
import { LEVELS } from "@/components/record-form/visibility"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"

/** Which obligation levels the form shows (WP-024 D8); filled fields and fields with errors are always shown. */
export function ObligationFilter({
  levels,
  onChange,
}: {
  levels: Obligation[]
  onChange: (levels: Obligation[]) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const toggle = (level: Obligation, on: boolean) =>
    onChange(LEVELS.filter((l) => (l === level ? on : levels.includes(l))))
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border px-3 py-2">
      <legend className="sr-only">{t("recordForm.filter")}</legend>
      <span className="text-sm font-medium" aria-hidden>
        {t("recordForm.filter")}
      </span>
      {LEVELS.map((level) => (
        <div key={level} className="flex items-center gap-2">
          <Checkbox
            id={`${id}-${level}`}
            checked={levels.includes(level)}
            onCheckedChange={(checked) => toggle(level, checked === true)}
          />
          <Label htmlFor={`${id}-${level}`} className="font-normal">
            {t(`recordForm.levels.${level}`)}
          </Label>
        </div>
      ))}
      <span className="text-xs text-muted-foreground">{t("recordForm.filterHint")}</span>
    </fieldset>
  )
}
