import { useEffect, useRef, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { ProjectWriteOut, ReleaseRef } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { FormBaseField } from "@/components/projects/form-base-field"
import { FormVersionField } from "@/components/projects/form-version-field"
import { LicenseField } from "@/components/projects/license-field"
import { ReleasePicker } from "@/components/projects/release-picker"
import { UriOverlapNotice } from "@/components/projects/uri-overlap-notice"
import { Advanced } from "@/components/technical-details"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useReleaseChoice } from "@/hooks/use-release-choice"
import type { FormBase } from "@/hooks/use-profile"
import { KINDS, useCreateProject, type FormVersion, type Kind } from "@/hooks/use-projects"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { COMMON_LICENSES, isLicense } from "@/lib/licenses"
import { isValidSlug, slugFromTitle } from "@/lib/slug"
import { overlapsOf } from "@/lib/uri-overlaps"

type Lang = "de" | "en"
type Draft = {
  kind: Kind
  title: Record<Lang, string>
  slug: string
  slugEdited: boolean
  visibility: "private" | "public"
  namespace: string
  form: FormVersion | null
  base: FormBase | null
  license: string
  /** Data models: start empty or build on a published version of another one (WP-119). */
  start: "empty" | "build"
  buildsOn: ReleaseRef | null
}
const FIELDS_AT_INPUTS = ["slug", "title", "namespace", "license"]
const EMPTY: Draft = {
  kind: "documentation",
  title: { de: "", en: "" },
  slug: "",
  slugEdited: false,
  visibility: "private",
  namespace: "",
  form: null,
  base: null,
  license: COMMON_LICENSES[0],
  start: "empty",
  buildsOn: null,
}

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

function toBody(draft: Draft) {
  const title = Object.fromEntries(
    Object.entries(draft.title)
      .map(([lang, text]) => [lang, text.trim()])
      .filter(([, text]) => text)
  )
  const form = draft.kind === "documentation" && draft.form ? draft.form : undefined
  const profile = draft.kind === "profile"
  const building = draft.kind === "ontology" && draft.start === "build" && draft.buildsOn
  return {
    kind: draft.kind,
    slug: draft.slug,
    title,
    visibility: draft.visibility,
    namespace: draft.namespace.trim() || undefined,
    form,
    base: profile && draft.base ? draft.base : undefined,
    license: profile ? draft.license : undefined,
    builds_on: building ? [building] : undefined,
  }
}

/** "Start empty" or "Build on an existing data model" with the version to build on (the newest of the first one preselected). */
function StartField({ draft, onChange }: { draft: Draft; onChange: (patch: Partial<Draft>) => void }) {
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
function TitleFields({
  draft,
  lang,
  error,
  onTitle,
}: {
  draft: Draft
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

/**
 * Start a project (mode `new`, ADR-0020). Plain choices first (ADR-0023); a documentation project chooses its form version here, so
 * it opens ready to document (WP-071 B5); a form chooses its data model, what it documents and its license, and opens in the empty
 * designer (WP-112). Short name and web address prefix are under "Advanced"; the short name follows the title.
 */
export function CreateProjectDialog() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const lang: Lang = i18n.language.startsWith("de") ? "de" : "en"
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [advanced, setAdvanced] = useState(false)
  const [created, setCreated] = useState<Pick<ProjectWriteOut, "slug" | "warnings"> | null>(null)
  const mutation = useCreateProject()
  const problem = mutation.error ? withoutFields(toProblem(mutation.error), FIELDS_AT_INPUTS) : null
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }))
  const onTitle = (which: Lang, text: string) =>
    setDraft((current) => {
      const title = { ...current.title, [which]: text }
      return {
        ...current,
        title,
        slug: current.slugEdited ? current.slug : slugFromTitle(title[lang] || title.de || title.en),
      }
    })
  const slugError =
    problem?.fields.slug ?? (draft.slug && !isValidSlug(draft.slug) ? t("projects.slugInvalid") : undefined)
  const hasTitle = Boolean(draft.title.de.trim() || draft.title.en.trim())
  const profile = draft.kind === "profile"
  const building = draft.kind === "ontology" && draft.start === "build"
  const ready =
    isValidSlug(draft.slug) &&
    hasTitle &&
    (!profile || (Boolean(draft.base) && isLicense(draft.license))) &&
    (!building || Boolean(draft.buildsOn))
  // Opens by itself when the short name needs attention (no usable title-based name, or an error).
  const openProject = (slug: string) => {
    setOpen(false)
    setDraft(EMPTY)
    setCreated(null)
    navigate(profile ? `/p/${slug}/form` : `/p/${slug}`)
  }
  // Another project already uses the web address prefix (WP-072): the project exists; say so before opening it.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (created) return openProject(created.slug)
    mutation.mutate(toBody(draft), {
      onSuccess: (project) => (overlapsOf(project.warnings).length ? setCreated(project) : openProject(project.slug)),
    })
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && created) return openProject(created.slug)
        setOpen(next)
        mutation.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button>{t("projects.create")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("projects.createTitle")}</DialogTitle>
          </DialogHeader>
          <ChoiceGroup
            legend={t("create.what")}
            value={draft.kind}
            onChange={(kind) => set({ kind })}
            choices={KINDS.map((kind) => ({
              value: kind,
              label: t(`create.kinds.${kind}`),
              description: t(`create.kindHints.${kind}`),
            }))}
          />
          <TitleFields draft={draft} lang={lang} error={problem?.fields.title} onTitle={onTitle} />
          {draft.kind === "documentation" && <FormVersionField value={draft.form} onChange={(form) => set({ form })} />}
          {draft.kind === "ontology" && <StartField draft={draft} onChange={set} />}
          {profile && <FormBaseField value={draft.base} onChange={(base) => set({ base })} />}
          {profile && (
            <LicenseField
              value={draft.license}
              error={problem?.fields.license}
              onChange={(license) => set({ license })}
            />
          )}
          <ChoiceGroup
            legend={t("create.visibility")}
            value={draft.visibility}
            onChange={(visibility) => set({ visibility })}
            choices={[
              { value: "private", label: t("projects.private") },
              { value: "public", label: t("projects.public") },
            ]}
          />
          <Advanced open={advanced || Boolean(slugError) || (hasTitle && !draft.slug)} onOpenChange={setAdvanced}>
            <TextField
              id="create-slug"
              label={t("projects.slug")}
              value={draft.slug}
              error={slugError}
              hint={t("projects.slugHint")}
              onChange={(slug) => set({ slug, slugEdited: true })}
            />
            <TextField
              id="create-namespace"
              label={t("projects.ownNamespace")}
              value={draft.namespace}
              error={problem?.fields.namespace}
              hint={t("projects.ownNamespaceHint")}
              onChange={(namespace) => set({ namespace })}
            />
          </Advanced>
          {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
          {created && <UriOverlapNotice warnings={created.warnings} />}
          <DialogFooter>
            {created ? (
              <Button type="submit">{t("uriOverlap.open")}</Button>
            ) : (
              <Button type="submit" disabled={!ready || mutation.isPending}>
                {draft.kind === "documentation"
                  ? t("create.submitDocumentation")
                  : profile
                    ? t("create.submitProfile")
                    : t("projects.createSubmit")}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
