import { useTranslation } from "react-i18next"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { BelongsToField } from "@/components/projects/belongs-to-field"
import { AddressFields, KindFields, TitleFields } from "@/components/projects/create-project-fields"
import { UriOverlapNotice } from "@/components/projects/uri-overlap-notice"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useCreateProjectForm } from "@/hooks/use-create-project-form"
import { KINDS } from "@/hooks/use-projects"
import { needsAlert } from "@/lib/api-errors"
import { isReady, type ProjectDraft } from "@/lib/new-project"

/** The dialog's one button: create (named by what comes next), or open the project once it exists. */
function SubmitButton({ draft, created, pending }: { draft: ProjectDraft; created: boolean; pending: boolean }) {
  const { t } = useTranslation()
  if (created) return <Button type="submit">{t("uriOverlap.open")}</Button>
  const label =
    draft.kind === "documentation"
      ? t("create.submitDocumentation")
      : draft.kind === "profile"
        ? t("create.submitProfile")
        : t("projects.createSubmit")
  return (
    <Button type="submit" disabled={!isReady(draft) || pending}>
      {label}
    </Button>
  )
}

/**
 * Start a project (mode `new`, ADR-0020). Plain choices first (ADR-0023); a documentation project chooses its form version here, so
 * it opens ready to document (WP-071 B5); a form chooses its data model, what it documents and its license, and opens in the empty
 * designer (WP-112). Short name and web address prefix are under "Advanced"; the short name follows the title. `organisation`
 * presets "Belongs to" (the organisation page, WP-204).
 */
export function CreateProjectDialog({ organisation }: { organisation?: string } = {}) {
  const { t } = useTranslation()
  const form = useCreateProjectForm(organisation)
  const { draft, set, problem } = form
  return (
    <Dialog open={form.open} onOpenChange={form.onOpenChange}>
      <DialogTrigger asChild>
        <Button>{t("projects.create")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={form.submit} className="grid gap-4">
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
          <TitleFields draft={draft} lang={form.lang} error={problem?.fields.title} onTitle={form.onTitle} />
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
          <BelongsToField
            id="create-organisation"
            value={draft.organisation}
            onChange={(organisation) => set({ organisation })}
          />
          <AddressFields
            draft={draft}
            open={form.advancedOpen}
            onOpenChange={form.setAdvanced}
            errors={{ slug: form.slugError, namespace: problem?.fields.namespace, uri: problem?.fields.uri }}
            onChange={set}
          />
          {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
          {form.created && <UriOverlapNotice warnings={form.created.warnings} />}
          <DialogFooter>
            <SubmitButton draft={draft} created={Boolean(form.created)} pending={form.mutation.isPending} />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
