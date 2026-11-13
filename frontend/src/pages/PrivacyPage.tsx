import { useTranslation } from "react-i18next"
import { PrivacyText } from "@/components/privacy/privacy-text"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { theme as buildTheme, type Theme } from "@/themes"
import { pickPrivacyText } from "@/themes/privacy"

/** `/privacy`, public (WP-108): the privacy notice of the instance in the UI language; not found for themes without a text. */
export function PrivacyPage({ current = buildTheme }: { current?: Theme }) {
  const { i18n } = useTranslation()
  const text = pickPrivacyText(current.privacy, i18n.resolvedLanguage ?? "en")
  if (!text) return <NotFoundPage />
  return (
    <div className="flex flex-1 flex-col p-4">
      <PrivacyText text={text} />
    </div>
  )
}
