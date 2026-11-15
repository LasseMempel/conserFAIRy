import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { ProjectWriteOut } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { AddressFields, KindFields, TitleFields } from "@/components/projects/create-project-fields"
import { UriOverlapNotice } from "@/components/projects/uri-overlap-notice"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { KINDS, useCreateProject } from "@/hooks/use-projects"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { isLicense } from "@/lib/licenses"
import { EMPTY_DRAFT, projectBody, type Lang, type ProjectDraft } from "@/lib/new-project"
import { isValidSlug, slugFromTitle } from "@/lib/slug"
import { overlapsOf } from "@/lib/uri-overlaps"

const FIELDS_AT_INPUTS = ["slug", "title", "namespace", "license"]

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
  const [draft, setDraft] = useState<ProjectDraft>(EMPTY_DRAFT)
  const [advanced, setAdvanced] = useState(false)
  const [created, setCreated] = useState<Pick<ProjectWriteOut, "slug" | "warnings"> | null>(null)
  const mutation = useCreateProject()
  const problem = mutation.error ? withoutFields(toProblem(mutation.error), FIELDS_AT_INPUTS) : null
  const set = (patch: Partial<ProjectDraft>) => setDraft((current) => ({ ...current, ...patch }))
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
    setDraft(EMPTY_DRAFT)
    setCreated(null)
    navigate(profile ? `/p/${slug}/form` : `/p/${slug}`)
  }
  // Another project already uses the web address prefix (WP-072): the project exists; say so before opening it.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (created) return openProject(created.slug)
    mutation.mutate(projectBody(draft), {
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
          <KindFields draft={draft} licenseError={problem?.fields.license} onChange={set} />
          <ChoiceGroup
            legend={t("create.visibility")}
            value={draft.visibility}
            onChange={(visibility) => set({ visibility })}
            choices={[
              { value: "private", label: t("projects.private") },
              { value: "public", label: t("projects.public") },
            ]}
          />
          <AddressFields
            draft={draft}
            open={advanced || Boolean(slugError) || (hasTitle && !draft.slug)}
            onOpenChange={setAdvanced}
            errors={{ slug: slugError, namespace: problem?.fields.namespace }}
            onChange={set}
          />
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
