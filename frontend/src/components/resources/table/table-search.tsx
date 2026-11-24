import { useTranslation } from "react-i18next"
import { Input } from "@/components/ui/input"

/** The search field above a table of entries (terms, classes, properties): finds them by their labels; `label` names what it
 * finds (terms by default). */
export function TableSearch({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label?: string
}) {
  const { t } = useTranslation()
  const text = label ?? t("resources.searchLabels")
  return (
    <Input
      type="search"
      value={value}
      placeholder={text}
      aria-label={text}
      className="max-w-sm"
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
