import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { KINDS, type Kind } from "@/hooks/use-projects"

/** All kinds or one kind. */
export function KindFilter({ value, onChange }: { value?: Kind; onChange: (kind?: Kind) => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={t("projects.filterByKind")}>
      <Button
        size="sm"
        variant={value ? "ghost" : "secondary"}
        aria-pressed={!value}
        onClick={() => onChange(undefined)}
      >
        {t("projects.allKinds")}
      </Button>
      {KINDS.map((kind) => (
        <Button
          key={kind}
          size="sm"
          variant={value === kind ? "secondary" : "ghost"}
          aria-pressed={value === kind}
          onClick={() => onChange(kind)}
        >
          {t(`projects.kindsPlural.${kind}`)}
        </Button>
      ))}
    </div>
  )
}
