import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { TechnicalDetails } from "@/components/technical-details"

/**
 * "Which web addresses?" for own work that is continued (WP-219, Q177): conserFAIRy addresses (default) or the file's own ones,
 * which are for addresses already published elsewhere and are fixed. The file's prefix, once known, only in the technical details.
 */
export function AddressesQuestion({
  fileAddresses,
  example,
  onChange,
}: {
  fileAddresses: boolean
  example?: string
  onChange: (fileAddresses: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-2">
      <ChoiceGroup
        legend={t("imports.addresses.question")}
        value={fileAddresses ? "file" : "conserfairy"}
        onChange={(v) => onChange(v === "file")}
        choices={[
          {
            value: "conserfairy",
            label: t("imports.addresses.conserfairy"),
            description: t("imports.addresses.conserfairyHint"),
          },
          { value: "file", label: t("imports.addresses.file"), description: t("imports.addresses.fileHint") },
        ]}
      />
      <TechnicalDetails rows={[{ label: t("imports.addresses.example"), value: example, mono: true }]} />
    </div>
  )
}
