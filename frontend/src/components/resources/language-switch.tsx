import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"

/** One display language for a whole table (ADR-0012), from the project's languages. */
export function LanguageSwitch({
  languages,
  value,
  onChange,
}: {
  languages: string[]
  value: string
  onChange: (lang: string) => void
}) {
  const { t } = useTranslation()
  if (languages.length < 2) return null
  return (
    <div className="flex gap-1" role="group" aria-label={t("resources.displayLanguage")}>
      {languages.map((lang) => (
        <Button
          key={lang}
          size="sm"
          variant={lang === value ? "secondary" : "ghost"}
          aria-pressed={lang === value}
          onClick={() => onChange(lang)}
        >
          {lang}
        </Button>
      ))}
    </div>
  )
}
