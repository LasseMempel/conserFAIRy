import { useTranslation } from "react-i18next"
import { pickLang, type LangMap } from "@/lib/lang"
import { cn } from "@/lib/utils"

/** A language map shown in the UI language (or `lang`); a fallback value is grey italics with its language tag. */
export function LangText({
  value,
  lang,
  className,
}: {
  value: LangMap | null | undefined
  lang?: string
  className?: string
}) {
  const { t, i18n } = useTranslation()
  const pick = pickLang(value, lang ?? i18n.language)
  if (!pick) return <span className={cn("text-muted-foreground", className)}>{t("common.none")}</span>
  if (!pick.fallback) return <span className={className}>{pick.text}</span>
  return (
    <span
      className={cn("text-muted-foreground italic", className)}
      lang={pick.lang}
      title={t("common.fallbackLanguage", { lang: pick.lang })}
    >
      {pick.text}
    </span>
  )
}
