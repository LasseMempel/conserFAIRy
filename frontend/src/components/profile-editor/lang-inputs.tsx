import { useId } from "react"
import { useTranslation } from "react-i18next"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { languageName, type LangMap } from "@/lib/lang"

const DEFAULT_LANGUAGES = ["de", "en"]

/** A text in several languages (a language map; default German and English); empty languages are dropped. */
export function LangInputs({
  legend,
  value,
  onChange,
  multiline = false,
  disabled = false,
  languages = DEFAULT_LANGUAGES,
  error,
}: {
  legend: string
  value: LangMap | undefined
  onChange: (next: LangMap) => void
  multiline?: boolean
  disabled?: boolean
  languages?: string[]
  error?: string
}) {
  const { i18n } = useTranslation()
  const id = useId()
  const set = (lang: string, text: string) => {
    const next = { ...(value ?? {}) }
    if (text) next[lang] = text
    else delete next[lang]
    onChange(next)
  }
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {languages.map((lang) => (
        <div key={lang} className="grid gap-1">
          <Label htmlFor={`${id}-${lang}`} className="text-xs font-normal text-muted-foreground">
            {languageName(lang, i18n.language)}
          </Label>
          {multiline ? (
            <Textarea
              id={`${id}-${lang}`}
              lang={lang}
              value={value?.[lang] ?? ""}
              disabled={disabled}
              onChange={(e) => set(lang, e.target.value)}
            />
          ) : (
            <Input
              id={`${id}-${lang}`}
              lang={lang}
              value={value?.[lang] ?? ""}
              disabled={disabled}
              onChange={(e) => set(lang, e.target.value)}
            />
          )}
        </div>
      ))}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
