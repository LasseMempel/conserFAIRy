import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listSourcesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ProfileOut, ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { ConflictDialog } from "@/components/conflict-dialog"
import { DownloadMenu } from "@/components/download-menu"
import { AddFieldDialog } from "@/components/profile-editor/add-field-dialog"
import { ClassFormSettings } from "@/components/profile-editor/class-form-settings"
import { ClassFormTabs } from "@/components/profile-editor/class-form-tabs"
import { DesignerContext, useDesigner, type DesignerState } from "@/components/profile-editor/designer-context"
import { FieldCards } from "@/components/profile-editor/field-card"
import { FieldSettings } from "@/components/profile-editor/field-settings"
import { GroupsDialog } from "@/components/profile-editor/groups-dialog"
import { OntologyUpgrade } from "@/components/profile-editor/ontology-upgrade"
import { StartForm } from "@/components/profile-editor/start-form"
import { MakeCopyDialog } from "@/components/project/make-copy-dialog"
import { SectionNav } from "@/components/section-nav"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-guard"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useClassNames } from "@/hooks/use-class-names"
import { useDesignerCopy } from "@/hooks/use-designer-copy"
import { staleProfile, useProfile, useReplaceProfile, useSaveProfile } from "@/hooks/use-profile"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { errorCode, toProblem } from "@/lib/api-errors"
import { projectDownloads } from "@/lib/export-urls"
import { pickLang } from "@/lib/lang"
import type { FormsDraft } from "@/lib/forms-draft"
import type { ProfileGroup } from "@/lib/profile-draft"
import { canEdit } from "@/lib/roles"

/** The form designer of a profile project (WP-022): loads the working copy, then hands it to the editor; a project without a form
 * yet starts one first (WP-112). */
export function ProfileDesigner({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const profile = useProfile(project.slug)
  if (profile.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (errorCode(profile.error) === "profile.missing") return <StartForm project={project} />
  if (profile.error || !profile.data) return <ProblemAlert problem={toProblem(profile.error)} />
  return <Designer project={project} profile={profile.data} />
}

/** The fields by group, each group a section with its own "add field" for editors; a side navigation jumps between them. */
function DesignerSections() {
  const { t, i18n } = useTranslation()
  const { draft, editable } = useDesigner()
  const groups = draft.topLevelByGroup(editable)
  const anchor = (index: number) => `designer-group-${index}`
  const title = (group: ProfileGroup | null) =>
    (group ? pickLang(group.label, i18n.language)?.text : null) ?? t("designer.otherGroup")
  return (
    <div className="grid gap-6 lg:grid-cols-[12rem_1fr]">
      <SectionNav
        label={t("designer.sections")}
        sections={groups.map((g, i) => ({ anchor: anchor(i), label: title(g.group) }))}
      />
      <div className="grid gap-8">
        {groups.map((g, i) => (
          <section
            key={g.group?.id ?? "other"}
            id={anchor(i)}
            aria-labelledby={`${anchor(i)}-h`}
            className="grid gap-3"
          >
            <h2 id={`${anchor(i)}-h`} className="text-lg font-semibold">
              {title(g.group)}
            </h2>
            <FieldCards fields={g.fields} />
            {editable && <AddFieldDialog section={null} group={g.group?.id ?? null} sectionName={title(g.group)} />}
          </section>
        ))}
      </div>
    </div>
  )
}

function Designer({ project, profile }: { project: ProjectDetailOut; profile: ProfileOut }) {
  const { t, i18n } = useTranslation()
  const { copy, active, setActive, dirty, saved, refreshed, change, stored, reload } = useDesignerCopy(profile)
  const [selected, setSelected] = useState<string | null>(null)
  const forms = copy.forms
  const sources = useQuery({ ...listSourcesOptions(), staleTime: 5 * 60_000 })
  const names = useClassNames(profile.ontology)
  const save = useSaveProfile(project.slug)
  const replace = useReplaceProfile(project.slug)
  const frozen = project.origin === "frozen"
  const editable = canEdit(project) && !frozen
  const guard = useUnsavedChangesGuard(editable && dirty)
  const update = (next: FormsDraft) => change(next.withBackReferences(names.labelOf))
  const state: DesignerState = {
    slug: project.slug,
    ontology: profile.ontology,
    formClass: active,
    forms,
    draft: forms.draftOf(active),
    editable,
    widgets: profile.widgets,
    sources: sources.data ?? [],
    selected,
    select: setSelected,
    change: (next) => update(forms.withDraft(active, next)),
    changeForms: (next) => update(next),
    show: (cls) => {
      setSelected(null)
      setActive(cls)
    },
    labelOf: (field) => pickLang(field.label, i18n.language)?.text ?? t("designer.unnamed"),
    classLabel: names.labelOf,
    className: names.nameOf,
  }
  const submit = () =>
    save.mutate({ revision: copy.revision, ...forms.body() }, { onSuccess: (result) => stored(forms, result.revision) })
  const conflict = staleProfile(save.error)
  return (
    <DesignerContext.Provider value={state}>
      <div className="grid gap-4">
        {!editable && (
          <Alert>
            <AlertDescription className="flex flex-wrap items-center gap-3">
              {frozen ? t("designer.readOnlyFrozen") : t("designer.readOnlyRole")}
              {frozen && <MakeCopyDialog project={project} />}
            </AlertDescription>
          </Alert>
        )}
        {editable && (
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background py-2">
            <Button type="button" onClick={submit} disabled={!dirty || save.isPending}>
              {t("designer.save")}
            </Button>
            <span className="text-sm text-muted-foreground" role="status">
              {dirty ? t("designer.unsaved") : saved ? t("designer.saved") : refreshed ? t("designer.refreshed") : ""}
            </span>
            <span className="ml-auto">
              <GroupsDialog namespace={project.effective_namespace} />
            </span>
          </div>
        )}
        {editable && <OntologyUpgrade slug={project.slug} profile={profile} dirty={dirty} />}
        {save.error && !conflict && <ProblemAlert problem={toProblem(save.error)} />}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <ClassFormTabs />
          <DownloadMenu downloads={projectDownloads(project.kind, project.slug, t)} />
        </div>
        <ClassFormSettings key={`settings-${active}`} />
        <DesignerSections key={active} />
        <FieldSettings />
        {conflict && (
          <ConflictDialog
            title={t("designer.conflictTitle")}
            description={t("designer.conflictDescription")}
            onKeepEditing={() => save.reset()}
            onReload={() => {
              replace(conflict)
              reload(conflict)
              setSelected(null)
              save.reset()
            }}
          />
        )}
        <UnsavedChangesDialog blocker={guard.blocker} />
      </div>
    </DesignerContext.Provider>
  )
}
