import { useId } from "react"
import { useTranslation } from "react-i18next"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { LangMap } from "@/lib/lang"

const LANGS = ["de", "en"] as const

/** A text in German and English (a language map); empty languages are dropped. */
export function LangInputs({ legend, value, onChange, multiline = false, disabled = false }: {
  legend: string; value: LangMap | undefined; onChange: (next: LangMap) => void; multiline?: boolean; disabled?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const set = (lang: string, text: string) => {
    const next = { ...(value ?? {}) }
    if (text) next[lang] = text
    else delete next[lang]
    onChange(next)
  }
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {LANGS.map((lang) => (
        <div key={lang} className="grid gap-1">
          <Label htmlFor={`${id}-${lang}`} className="text-xs font-normal text-muted-foreground">{t(`designer.lang.${lang}`)}</Label>
          {multiline
            ? <Textarea id={`${id}-${lang}`} value={value?.[lang] ?? ""} disabled={disabled} onChange={(e) => set(lang, e.target.value)} />
            : <Input id={`${id}-${lang}`} value={value?.[lang] ?? ""} disabled={disabled} onChange={(e) => set(lang, e.target.value)} />}
        </div>
      ))}
    </fieldset>
  )
}
