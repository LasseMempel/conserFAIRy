import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import type { ReleaseRef } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { FormBaseField } from "@/components/projects/form-base-field"
import { FormVersionField } from "@/components/projects/form-version-field"
import { LicenseField } from "@/components/projects/license-field"
import { ReleasePicker } from "@/components/projects/release-picker"
import { Advanced } from "@/components/technical-details"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useReleaseChoice } from "@/hooks/use-release-choice"
import { needsProjectUri, type Lang, type ProjectDraft } from "@/lib/new-project"

/** A labelled text input with its error or hint below. */
function TextField({
  id,
  label,
  value,
  error,
  hint,
  onChange,
}: {
  id: string
  label: string
  value: string
  error?: string
  hint?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} />
      {(error || hint) && (
        <p className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{error ?? hint}</p>
      )}
    </div>
  )
}

/** "Start empty" or "Build on an existing data model" with the version to build on (the newest of the first one preselected). */
function StartField({ draft, onChange }: { draft: ProjectDraft; onChange: (patch: Partial<ProjectDraft>) => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-3">
      <ChoiceGroup
        legend={t("create.start")}
        value={draft.start}
        onChange={(start) => onChange({ start })}
        choices={[
          { value: "empty", label: t("create.startEmpty") },
          { value: "build", label: t("create.startBuild"), description: t("create.startBuildHint") },
        ]}
      />
      {draft.start === "build" && <BuildsOnField onChange={(buildsOn) => onChange({ buildsOn })} />}
    </div>
  )
}

function BuildsOnField({ onChange }: { onChange: (value: ReleaseRef | null) => void }) {
  const { t } = useTranslation()
  const choice = useReleaseChoice()
  const { project, version } = choice
  // The preselected version counts as chosen; the draft follows every change of it.
  const report = useRef(onChange)
  useEffect(() => {
    report.current = onChange
  })
  useEffect(() => report.current(project && version ? { project, version } : null), [project, version])
  return (
    <ReleasePicker choice={choice} id="create-builds-on" label={t("buildsOn.model")} empty={t("buildsOn.noModels")} />
  )
}

/** The title in the UI language, and the other language on request ("Add translation"). */
export function TitleFields({
  draft,
  lang,
  error,
  onTitle,
}: {
  draft: ProjectDraft
  lang: Lang
  error?: string
  onTitle: (lang: Lang, text: string) => void
}) {
  const { t } = useTranslation()
  const other: Lang = lang === "de" ? "en" : "de"
  const [translate, setTranslate] = useState(false)
  return (
    <div className="grid gap-2">
      <TextField
        id="create-title"
        label={t("create.title")}
        value={draft.title[lang]}
        error={error}
        onChange={(text) => onTitle(lang, text)}
      />
      {translate ? (
        <TextField
          id="create-title-other"
          label={t(`create.titleIn.${other}`)}
          value={draft.title[other]}
          onChange={(text) => onTitle(other, text)}
        />
      ) : (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="justify-self-start px-0"
          onClick={() => setTranslate(true)}
        >
          {t("create.addTranslation")}
        </Button>
      )}
    </div>
  )
}

/** What only one kind asks for: a documentation project's form version, a data model's start, a form's base and license. */
export function KindFields({
  draft,
  licenseError,
  onChange,
}: {
  draft: ProjectDraft
  licenseError?: string
  onChange: (patch: Partial<ProjectDraft>) => void
}) {
  if (draft.kind === "documentation")
    return <FormVersionField value={draft.form} onChange={(form) => onChange({ form })} />
  if (draft.kind === "ontology") return <StartField draft={draft} onChange={onChange} />
  if (draft.kind !== "profile") return null
  return (
    <>
      <FormBaseField value={draft.base} onChange={(base) => onChange({ base })} />
      <LicenseField value={draft.license} error={licenseError} onChange={(license) => onChange({ license })} />
    </>
  )
}

/** Short name and web address prefix, under "Advanced" (ADR-0023); editing the short name stops it following the title. A prefix
 * ending with ":" also asks for the project's web address (WP-224). */
export function AddressFields({
  draft,
  open,
  onOpenChange,
  errors,
  onChange,
}: {
  draft: ProjectDraft
  open: boolean
  onOpenChange: (open: boolean) => void
  errors: { slug?: string; namespace?: string; uri?: string }
  onChange: (patch: Partial<ProjectDraft>) => void
}) {
  const { t } = useTranslation()
  return (
    <Advanced open={open} onOpenChange={onOpenChange}>
      <TextField
        id="create-slug"
        label={t("projects.slug")}
        value={draft.slug}
        error={errors.slug}
        hint={t("projects.slugHint")}
        onChange={(slug) => onChange({ slug, slugEdited: true })}
      />
      <TextField
        id="create-namespace"
        label={t("projects.ownNamespace")}
        value={draft.namespace}
        error={errors.namespace}
        hint={t("projects.ownNamespaceHint")}
        onChange={(namespace) => onChange({ namespace })}
      />
      {needsProjectUri(draft) && (
        <TextField
          id="create-uri"
          label={t("projects.projectUri")}
          value={draft.uri}
          error={errors.uri}
          hint={t("projects.projectUriHint")}
          onChange={(uri) => onChange({ uri })}
        />
      )}
    </Advanced>
  )
}
