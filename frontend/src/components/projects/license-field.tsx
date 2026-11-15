import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { COMMON_LICENSES, isLicense, licenseName } from "@/lib/licenses"

const OTHER = "other"
const HINTS = ["by", "bySa", "zero"] as const

/** The license of a new project (WP-112 D2): the common licenses by name, or the web address of another one. */
export function LicenseField({
  value,
  error,
  onChange,
}: {
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const known = (COMMON_LICENSES as readonly string[]).includes(value)
  const [other, setOther] = useState(!known)
  const choice = other ? OTHER : value
  const invalid = other && value !== "" && !isLicense(value)
  return (
    <div className="grid gap-2">
      <ChoiceGroup
        legend={t("license.legend")}
        value={choice}
        onChange={(next) => {
          setOther(next === OTHER)
          onChange(next === OTHER ? "" : next)
        }}
        choices={[
          ...COMMON_LICENSES.map((url, index) => ({
            value: url as string,
            label: licenseName(url),
            description: t(`license.hints.${HINTS[index]}`),
          })),
          { value: OTHER, label: t("license.other") },
        ]}
      />
      {other && (
        <div className="grid gap-1">
          <Label htmlFor="license-other">{t("license.otherAddress")}</Label>
          <Input
            id="license-other"
            type="url"
            value={value}
            maxLength={2000}
            aria-invalid={invalid || Boolean(error)}
            onChange={(e) => onChange(e.target.value.trim())}
          />
          {(invalid || error) && <p className="text-xs text-destructive">{error ?? t("license.invalid")}</p>}
        </div>
      )}
    </div>
  )
}
