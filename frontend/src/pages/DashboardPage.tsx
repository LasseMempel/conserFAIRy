import { useTranslation } from "react-i18next"
import { DataCard } from "@/components/data-card"

const CARDS = [
  { title: "dashboard.card1Title", description: "dashboard.card1Description" },
  { title: "dashboard.card2Title", description: "dashboard.card2Description" },
  { title: "dashboard.card3Title", description: "dashboard.card3Description" },
] as const

export function DashboardPage() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div className="grid auto-rows-min gap-4 md:grid-cols-3">
        {CARDS.map((card) => (
          <DataCard
            key={card.title}
            title={t(card.title)}
            description={t(card.description)}
            content={<p>{t("dashboard.cardContent")}</p>}
          />
        ))}
      </div>
      <DataCard
        title={t("dashboard.mainTitle")}
        description={t("dashboard.mainDescription")}
        content={<p>{t("dashboard.mainContent")}</p>}
        className="md:min-h-min"
      />
    </div>
  )
}
