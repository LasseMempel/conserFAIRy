import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listSourcesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ProfileOut, ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { ConflictDialog } from "@/components/conflict-dialog"
import { AddFieldDialog } from "@/components/profile-editor/add-field-dialog"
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
import { staleProfile, useProfile, useReplaceProfile, useSaveProfile } from "@/hooks/use-profile"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { errorCode, toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"
import { defaultForm, withDefaultForm } from "@/lib/class-forms"
import { ProfileDraft, type ProfileGroup } from "@/lib/profile-draft"
import { canEdit } from "@/lib/roles"

/** The edited copy and the revision it is based on, always set together (ADR-0024 A1). */
type Copy = { draft: ProfileDraft; revision: number }

function copyOf(profile: ProfileOut): Copy {
  return {
    draft: new ProfileDraft(defaultForm(profile).fields, defaultForm(profile).groups),
    revision: profile.revision,
  }
}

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

/** The edited copy and what the save bar says about it: unsaved changes, saved, or replaced by a newer revision. */
function useDesignerCopy(profile: ProfileOut) {
  const [copy, setCopy] = useState(() => copyOf(profile))
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [refreshed, setRefreshed] = useState(false)
  const [seen, setSeen] = useState(profile.revision)
  // A newer revision from the query (refetch, ADR-0024 A2): a clean copy is replaced with a notice; a changed copy keeps its old
  // revision, so the save answers 409 and the conflict dialog runs.
  if (profile.revision !== seen) {
    setSeen(profile.revision)
    if (profile.revision > copy.revision && !dirty) {
      setCopy(copyOf(profile))
      setRefreshed(true)
    }
  }
  const change = (next: ProfileDraft) => {
    setCopy((current) => ({ ...current, draft: next }))
    setDirty(true)
    setSaved(false)
    setRefreshed(false)
  }
  const stored = (draft: ProfileDraft, revision: number) => {
    setCopy({ draft, revision })
    setDirty(false)
    setSaved(true)
  }
  const reload = (newer: ProfileOut) => {
    setCopy(copyOf(newer))
    setDirty(false)
  }
  return { copy, dirty, saved, refreshed, change, stored, reload }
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
  const { copy, dirty, saved, refreshed, change, stored, reload } = useDesignerCopy(profile)
  const [selected, setSelected] = useState<string | null>(null)
  const draft = copy.draft
  const sources = useQuery({ ...listSourcesOptions(), staleTime: 5 * 60_000 })
  const save = useSaveProfile(project.slug)
  const replace = useReplaceProfile(project.slug)
  const frozen = project.origin === "frozen"
  const editable = canEdit(project) && !frozen
  const guard = useUnsavedChangesGuard(editable && dirty)
  const state: DesignerState = {
    slug: project.slug,
    formClass: defaultForm(profile).class,
    draft,
    editable,
    widgets: profile.widgets,
    sources: sources.data ?? [],
    selected,
    select: setSelected,
    change,
    labelOf: (field) => pickLang(field.label, i18n.language)?.text ?? t("designer.unnamed"),
  }
  const submit = () =>
    save.mutate(
      { revision: copy.revision, ...withDefaultForm(profile, draft.fields, draft.groups) },
      {
        onSuccess: (result) => stored(draft, result.revision),
      }
    )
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
        <DesignerSections />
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
