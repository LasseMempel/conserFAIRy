import { useTranslation } from "react-i18next"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { LangText } from "@/components/values/lang-text"
import type { ReleaseChoice } from "@/hooks/use-release-choice"

/** Data model and version selects for a `useReleaseChoice`; `onPick` is told after every change by the user. */
export function ReleasePicker({
  choice,
  id,
  label,
  empty,
  onPick,
}: {
  choice: ReleaseChoice
  id: string
  label: string
  empty: string
  onPick?: () => void
}) {
  const { t } = useTranslation()
  if (choice.loading) return <Spinner aria-label={t("common.loading")} />
  if (!choice.released.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label htmlFor={`${id}-model`}>{label}</Label>
        <Select
          value={choice.project}
          onValueChange={(next) => {
            choice.chooseProject(next)
            onPick?.()
          }}
        >
          <SelectTrigger id={`${id}-model`}>
            <SelectValue placeholder={t("recordForm.choose")} />
          </SelectTrigger>
          <SelectContent>
            {choice.released.map((p) => (
              <SelectItem key={p.slug} value={p.slug}>
                <LangText value={p.title} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-version`}>{t("pin.version")}</Label>
        <Select
          value={choice.version}
          disabled={!choice.releases.length}
          onValueChange={(next) => {
            choice.chooseVersion(next)
            onPick?.()
          }}
        >
          <SelectTrigger id={`${id}-version`} className="w-40">
            <SelectValue placeholder={t("recordForm.choose")} />
          </SelectTrigger>
          <SelectContent>
            {choice.releases.map((r) => (
              <SelectItem key={r.version} value={r.version}>
                {r.version}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
