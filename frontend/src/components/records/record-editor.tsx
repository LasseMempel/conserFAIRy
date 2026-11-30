import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useSearchParams } from "react-router-dom"
import type { PinnedClassForm, ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import { ConnectionsSection } from "@/components/connections/connections-section"
import { EntryRdf } from "@/components/entry-rdf"
import { ProblemAlert } from "@/components/problem-alert"
import { TechnicalDetails } from "@/components/technical-details"
import { RecordForm } from "@/components/record-form/record-form"
import { LinkedLists } from "@/components/records/linked-lists"
import { MergeDialog } from "@/components/records/merge-dialog"
import { NewRecordChooser } from "@/components/records/new-record-menu"
import { CompletenessCheck } from "@/components/records/completeness-check"
import { RecordCodeInput } from "@/components/records/record-code-input"
import { RecordMenu } from "@/components/records/record-menu"
import { IssueBadges } from "@/components/records/issue-badges"
import { ReadOnlyNote } from "@/components/records/replaced-notice"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-guard"
import { useRecordEditor } from "@/hooks/use-record-editor"
import { useRecord, useRecordSchemas, type RecordSchemas } from "@/hooks/use-records"
import type { RecordDraft } from "@/lib/record-drafts"
import { toProblem } from "@/lib/api-errors"
import { linkPreset } from "@/lib/linked-lists"
import { classLabel, formByClass, formOfType } from "@/lib/record-classes"
import { recordTitle } from "@/lib/records"

/** "Draft found": restore or discard; an old draft without base says when the record was saved after it (WP-074 D2). */
function DraftOffer({
  offer,
  updatedAt,
  onRestore,
  onDiscard,
}: {
  offer: RecordDraft
  updatedAt: string | null
  onRestore: () => void
  onDiscard: () => void
}) {
  const { t, i18n } = useTranslation()
  const older = !offer.base && updatedAt !== null && Date.parse(updatedAt) > Date.parse(offer.savedAt)
  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span>{t("records.draft.found", { time: new Date(offer.savedAt).toLocaleString(i18n.language) })}</span>
        {older && <span>{t("records.draft.older")}</span>}
        <Button type="button" size="sm" onClick={onRestore}>
          {t("records.draft.restore")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>
          {t("records.draft.discard")}
        </Button>
      </AlertDescription>
    </Alert>
  )
}

/** The form of one record with its save, notices, draft offer and merge dialog; while the draft offer is open the form is
 * read-only (WP-074 D4). */
function EditorBody({
  project,
  schemas,
  record,
  form,
}: {
  project: ProjectDetailOut
  schemas: RecordSchemas
  record: RecordOut | null
  form: PinnedClassForm | undefined
}) {
  const { t, i18n } = useTranslation()
  const [formVersion] = useState(project.pinned_profile?.version)
  const [params] = useSearchParams()
  const [initial] = useState(() =>
    record ? {} : linkPreset(schemas.structure, schemas.ui, params.get("link"), params.get("to"))
  )
  const {
    editable,
    base,
    raw,
    change,
    notice,
    findings,
    dirty,
    guard,
    draft,
    restore,
    save,
    conflict,
    resolve,
    error,
    pending,
    codeInput,
  } = useRecordEditor(project, schemas, record, form, initial)
  const newTitle = t("records.newOf", { name: form ? classLabel(form, i18n.language) : t("records.label") })
  const blocked = findings.errors.size > 0
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{record ? recordTitle(record, t) : newTitle}</h2>
        <IssueBadges issues={base.issues} />
        <div className="ml-auto flex items-center gap-2">
          {record && (
            <RecordMenu
              slug={project.slug}
              record={record}
              editable={editable}
              onDeleted={() => {
                draft.clear()
                guard.allow()
              }}
            />
          )}
          {editable && (
            <Button
              type="button"
              onClick={save}
              disabled={blocked || Boolean(draft.offer) || pending || (Boolean(record) && !dirty)}
            >
              {t("records.save")}
            </Button>
          )}
        </div>
      </div>
      {draft.offer && (
        <DraftOffer offer={draft.offer} updatedAt={base.updatedAt} onRestore={restore} onDiscard={draft.discard} />
      )}
      {project.pinned_profile?.version !== formVersion && (
        <Alert>
          <AlertDescription role="status">{t("records.formVersionChanged")}</AlertDescription>
        </Alert>
      )}
      {!editable && <ReadOnlyNote slug={project.slug} record={record} />}
      {blocked && editable && (
        <p role="alert" className="text-sm text-destructive">
          {t("records.structureErrors")}
        </p>
      )}
      {notice && (
        <Alert>
          <AlertDescription role="status">
            {t(notice === "saved" ? "records.saved" : "records.merged")}
          </AlertDescription>
        </Alert>
      )}
      {error && <ProblemAlert problem={toProblem(error)} />}
      <RecordForm
        slug={project.slug}
        structure={schemas.structure}
        ui={schemas.ui}
        data={raw}
        onChange={change}
        errors={findings.errors}
        missing={findings.missing}
        issues={dirty ? [] : base.issues}
        readOnly={!editable || Boolean(draft.offer)}
      />
      {!record && editable && <RecordCodeInput {...codeInput} disabled={Boolean(draft.offer)} />}
      {record && (
        <LinkedLists project={project} record={record} lists={schemas.ui["ui:lists"] ?? []} editable={editable} />
      )}
      {record && <ConnectionsSection slug={project.slug} entry={{ record: record.id }} />}
      {record && <CompletenessCheck slug={project.slug} recordId={record.id} schemas={schemas} />}
      {record && (
        <TechnicalDetails>
          <EntryRdf slug={project.slug} entry={{ record: record.id }} />
        </TechnicalDetails>
      )}
      <UnsavedChangesDialog blocker={guard.blocker} />
      {conflict && (
        <MergeDialog conflicts={conflict} structure={schemas.structure} ui={schemas.ui} onResolve={resolve} />
      )}
    </div>
  )
}

/**
 * A new (no `recordId`; `cls`: the class IRI of its class form, none: the list of pages, WP-172 D1) or existing record of a documentation project, with the
 * class form of its class in the pinned profile (WP-135). Remount it per record or class form (the page keys it).
 */
export function RecordEditor({
  project,
  recordId,
  cls: newClass = null,
}: {
  project: ProjectDetailOut
  recordId?: string
  cls?: string | null
}) {
  const { t } = useTranslation()
  const record = useRecord(project.slug, recordId)
  const form = recordId ? formOfType(project, record.data?.type) : newClass ? formByClass(project, newClass) : undefined
  const cls = recordId ? record.data?.type : form?.uri
  const schemas = useRecordSchemas(project.slug, cls ? project.pinned_profile?.version : undefined, cls)
  const back = (
    <Link to={`/p/${project.slug}/records`} className="text-sm underline underline-offset-2">
      {t("records.backToList")}
    </Link>
  )
  if (!project.pinned_profile)
    return (
      <div className="grid gap-2">
        {back}
        <p className="text-sm text-muted-foreground">{t("records.noPin")}</p>
      </div>
    )
  if (!recordId && newClass === null)
    return (
      <div className="grid gap-2">
        {back}
        <NewRecordChooser project={project} />
      </div>
    )
  if (!recordId && !form)
    return (
      <div className="grid gap-2">
        {back}
        <p className="text-sm text-muted-foreground">{t("records.unknownForm")}</p>
      </div>
    )
  if (schemas.isLoading || (recordId && record.isLoading)) return <Spinner aria-label={t("common.loading")} />
  const problem = schemas.error ?? (recordId ? record.error : null)
  if (problem || !schemas.data)
    return (
      <div className="grid gap-2">
        {back}
        <ProblemAlert problem={toProblem(problem)} />
      </div>
    )
  return (
    <div className="grid gap-4">
      {back}
      <EditorBody
        project={project}
        schemas={schemas.data}
        record={recordId ? (record.data ?? null) : null}
        form={form}
      />
    </div>
  )
}
