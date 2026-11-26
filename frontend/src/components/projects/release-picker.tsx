import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProjectOwners } from "@/components/projects/project-owners"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { LangText } from "@/components/values/lang-text"
import type { ReleaseChoice } from "@/hooks/use-release-choice"

/** Whom a data model belongs to, after its title: the organisation, else the owners (WP-211 D3). */
function BelongsTo({ project }: { project: ProjectOut }) {
  if (project.organisation) {
    return <LangText value={project.organisation.name} className="ml-2 text-sm text-muted-foreground" />
  }
  return <ProjectOwners owners={project.owners} className="ml-2" />
}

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
  const chosen = choice.released.find((p) => p.slug === choice.project)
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
                <BelongsTo project={p} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {chosen && !chosen.organisation && <ProjectOwners owners={chosen.owners} links />}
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
