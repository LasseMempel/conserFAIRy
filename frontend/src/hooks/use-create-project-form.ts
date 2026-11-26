import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import type { ProjectWriteOut } from "@/api/app/types.gen"
import { useCreateProject } from "@/hooks/use-projects"
import { toProblem, withoutFields } from "@/lib/api-errors"
import { EMPTY_DRAFT, hasTitle, projectBody, withTitle, type Lang, type ProjectDraft } from "@/lib/new-project"
import { isValidSlug } from "@/lib/slug"
import { overlapsOf } from "@/lib/uri-overlaps"

const FIELDS_AT_INPUTS = ["slug", "title", "namespace", "uri", "license"]

/** The dialog's draft in the interface language: `set` merges a patch, `onTitle` lets the short name follow the title. */
function useProjectDraft() {
  const { i18n } = useTranslation()
  const lang: Lang = i18n.language.startsWith("de") ? "de" : "en"
  const [draft, setDraft] = useState<ProjectDraft>(EMPTY_DRAFT)
  const set = (patch: Partial<ProjectDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const onTitle = (which: Lang, text: string) => setDraft((current) => withTitle(current, which, text, lang))
  return { lang, draft, setDraft, set, onTitle }
}

/** State of the "new project" dialog: the draft, the create request and what happens after it. A project whose web address
 * prefix another project already uses exists already: the dialog says so (`created`) before opening it (WP-072). `organisation`
 * (a segment) presets "Belongs to" each time the dialog opens; it stays changeable (WP-204). */
export function useCreateProjectForm(organisation?: string) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { lang, draft, setDraft, set, onTitle } = useProjectDraft()
  const [open, setOpen] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const [created, setCreated] = useState<Pick<ProjectWriteOut, "slug" | "warnings"> | null>(null)
  const mutation = useCreateProject()
  const problem = mutation.error ? withoutFields(toProblem(mutation.error), FIELDS_AT_INPUTS) : null
  const slugError =
    problem?.fields.slug ?? (draft.slug && !isValidSlug(draft.slug) ? t("projects.slugInvalid") : undefined)
  const openProject = (slug: string) => {
    setOpen(false)
    setDraft(EMPTY_DRAFT)
    setCreated(null)
    navigate(draft.kind === "profile" ? `/p/${slug}/form` : `/p/${slug}`)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (created) return openProject(created.slug)
    mutation.mutate(projectBody(draft), {
      onSuccess: (project) => (overlapsOf(project.warnings).length ? setCreated(project) : openProject(project.slug)),
    })
  }
  const onOpenChange = (next: boolean) => {
    if (!next && created) return openProject(created.slug)
    if (next && organisation) set({ organisation })
    setOpen(next)
    mutation.reset()
  }
  // "Advanced" opens by itself when the short name needs attention (no usable title-based name, or an error).
  const advancedOpen = advanced || Boolean(slugError) || (hasTitle(draft) && !draft.slug)
  return {
    lang,
    open,
    onOpenChange,
    draft,
    set,
    onTitle,
    advancedOpen,
    setAdvanced,
    created,
    mutation,
    problem,
    slugError,
    submit,
  }
}
