import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { viewsOf, type BrowserKind, type ViewOf } from "@/lib/view-preference"

/** A small button group that switches between the views of a kind. */
export function ViewSwitch<K extends BrowserKind>({
  kind,
  value,
  onChange,
}: {
  kind: K
  value: ViewOf<K>
  onChange: (view: ViewOf<K>) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex gap-1" role="group" aria-label={t("resources.view")}>
      {viewsOf(kind).map((option) => (
        <Button
          key={option}
          size="sm"
          variant={value === option ? "secondary" : "ghost"}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {t(`resources.views.${option as ViewOf<BrowserKind>}`)}
        </Button>
      ))}
    </div>
  )
}
