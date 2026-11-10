import { useTranslation } from "react-i18next"
import { SetupWizard } from "@/components/imports/setup-wizard"
import { useSession } from "@/hooks/use-session"

export function SetupPage() {
  const { t } = useTranslation()
  const { isAuthenticated, isLoading } = useSession()
  if (isLoading) return null
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">{t("setup.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("setup.description")}</p>
      {isAuthenticated ? <SetupWizard /> : <p className="text-sm">{t("setup.signInRequired")}</p>}
    </div>
  )
}
