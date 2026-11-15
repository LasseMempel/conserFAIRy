import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { FreeText } from "@/components/vocabulary-picker/types"

/** Free text when no concept fits (ADR-0021): always allowed, saved with a warning, never given a URI. */
export function FreeTextPanel({ onPick }: { onPick: (value: FreeText) => void }) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState("")
  const [lang, setLang] = useState(i18n.language.split("-")[0])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim()) onPick({ text: text.trim(), lang: lang.trim() || undefined })
  }
  return (
    <form onSubmit={submit} className="grid gap-2 p-2">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t("picker.freeText")}
          maxLength={500}
        />
        <Input
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          aria-label={t("picker.language")}
          className="w-16"
          maxLength={8}
        />
      </div>
      <p className="text-xs text-muted-foreground">{t("picker.freeTextHint")}</p>
      <Button type="submit" size="sm" disabled={!text.trim()}>
        {t("picker.useText")}
      </Button>
    </form>
  )
}
