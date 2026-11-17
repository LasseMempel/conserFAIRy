import { useTranslation } from "react-i18next"
import type { RecordHit, RecordSearchGroup } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { pickLang } from "@/lib/lang"

export type Group = RecordSearchGroup["group"]

/** Search hits in their groups, in the server's order (this project, other projects, public); empty groups are left out. */
export function ThingResults({
  groups,
  onPick,
}: {
  groups: RecordSearchGroup[]
  onPick: (group: Group, hit: RecordHit) => void
}) {
  const { t, i18n } = useTranslation()
  const text = (map: Record<string, string>) => pickLang(map, i18n.language)?.text
  return (
    <div className="grid gap-3" aria-label={t("recordForm.searchResults")} role="group">
      {groups
        .filter((group) => group.hits.length > 0)
        .map((group) => (
          <section key={group.group} aria-label={t(`recordForm.found.${group.group}`)} className="grid gap-1">
            <h4 className="text-xs font-medium text-muted-foreground">{t(`recordForm.found.${group.group}`)}</h4>
            <ul className="grid gap-1">
              {group.hits.map((hit) => (
                <li key={hit.uri} className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => onPick(group.group, hit)}>
                    {hit.label}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {[text(hit.project_title), text(hit.class_label)].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  )
}
