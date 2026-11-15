import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-1 flex-col items-start gap-2 p-4">
      <h1 className="text-xl font-semibold">{t("notFound.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("notFound.description")}</p>
      <Link to="/" className="text-sm underline underline-offset-2">
        {t("notFound.back")}
      </Link>
    </div>
  )
}
