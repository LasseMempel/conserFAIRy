import { useState } from "react"
import { Check } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { ReleaseClassOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { ReleasePicker } from "@/components/projects/release-picker"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useReleaseChoice } from "@/hooks/use-release-choice"
import { useReleaseClasses, type FormBase } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"

/**
 * What a new form builds on (WP-112): a data model with a published version (the newest preselected) and the kind of thing the form
 * documents, chosen by name and definition from that version (ADR-0023: no web addresses). `value` stays empty until a kind is chosen.
 */
export function FormBaseField({
  value,
  onChange,
}: {
  value: FormBase | null
  onChange: (value: FormBase | null) => void
}) {
  const { t } = useTranslation()
  const choice = useReleaseChoice(value && { project: value.ontology, version: value.version })
  const { project: ontology, version } = choice
  return (
    <div className="grid gap-3">
      <ReleasePicker
        choice={choice}
        id="form-base"
        label={t("formBase.dataModel")}
        empty={t("formBase.noDataModels")}
        onPick={() => onChange(null)}
      />
      {ontology && (
        <ClassChooser
          ontology={ontology}
          version={version}
          chosen={value?.ontology === ontology && value.version === version ? value.default_class : null}
          onChoose={(cls) => onChange({ ontology, version, default_class: cls })}
        />
      )}
    </div>
  )
}

/** "What do you document?": the classes of the release with search over name and definition (also the designer's "add a form
 * part", WP-156). */
export function ClassChooser({
  ontology,
  version,
  chosen,
  onChoose,
}: {
  ontology: string
  version: string
  chosen: string | null
  onChoose: (uri: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState("")
  const classes = useReleaseClasses(ontology, version)
  const text = (map: Record<string, string> | undefined) => pickLang(map, i18n.language)?.text
  const labelOf = (c: ReleaseClassOut) => text(c.label) ?? t("formBase.unnamed")
  const needle = search.trim().toLocaleLowerCase(i18n.language)
  const visible = (classes.data ?? []).filter(
    (c) => !needle || `${labelOf(c)} ${text(c.definition) ?? ""}`.toLocaleLowerCase(i18n.language).includes(needle)
  )
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{t("formBase.what")}</legend>
      <p className="text-xs text-muted-foreground">{t("formBase.whatHint")}</p>
      <Input
        type="search"
        aria-label={t("formBase.search")}
        placeholder={t("formBase.search")}
        value={search}
        maxLength={200}
        onChange={(e) => setSearch(e.target.value)}
      />
      {classes.isLoading && <Spinner aria-label={t("common.loading")} />}
      {classes.error && <ProblemAlert problem={toProblem(classes.error)} />}
      {classes.data && !visible.length && <p className="text-sm text-muted-foreground">{t("formBase.noClasses")}</p>}
      <ul className="grid max-h-64 gap-1 overflow-y-auto" aria-label={t("formBase.what")}>
        {visible.map((c) => (
          <li key={c.uri}>
            <button
              type="button"
              aria-pressed={c.uri === chosen}
              onClick={() => onChoose(c.uri)}
              className="grid w-full grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 rounded-md border p-2 text-left hover:bg-accent aria-pressed:border-primary aria-pressed:bg-accent"
            >
              <span className="font-medium">{labelOf(c)}</span>
              {c.uri === chosen ? <Check aria-hidden className="size-4 text-primary" /> : <span />}
              {text(c.definition) && (
                <span className="col-span-2 line-clamp-2 text-xs text-muted-foreground">{text(c.definition)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}
