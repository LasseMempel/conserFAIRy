import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useLocation, useNavigate } from "react-router-dom"
import type { ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { RecordForm } from "@/components/record-form/record-form"
import type { Json, JsonObject } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import { MergeDialog } from "@/components/records/merge-dialog"
import { CompletenessCheck } from "@/components/records/completeness-check"
import { IssueBadges } from "@/components/records/record-list"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EllipsisIcon } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-guard"
import { staleCurrent, useRecord, useRecordMutations, useRecordSchemas, type RecordSchemas } from "@/hooks/use-records"
import { useRecordDraft } from "@/hooks/use-record-draft"
import type { RecordDraft } from "@/lib/record-drafts"
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard"
import { toProblem } from "@/lib/api-errors"
import { linkedDataDownloads, recordExportUrl } from "@/lib/export-urls"
import { mergeRecords, resolveConflicts, type MergeResult } from "@/lib/record-merge"
import { recordTitle } from "@/lib/records"
import { canEdit } from "@/lib/roles"

type Base = { data: JsonObject; updatedAt: string | null; issues: RecordOut["issues"] }

/** The record's secondary actions (ADR-0023): linked-data downloads and, for editors, delete after confirmation. */
function RecordMenu({
  slug,
  id,
  editable,
  onDeleted,
}: {
  slug: string
  id: string
  editable: boolean
  onDeleted: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { remove } = useRecordMutations(slug)
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("records.menu")}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {linkedDataDownloads((format) => recordExportUrl(slug, id, format), t).map((download) => (
            <DropdownMenuItem key={download.href} asChild>
              <a href={download.href} download>
                {download.label}
              </a>
            </DropdownMenuItem>
          ))}
          {editable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                {t("records.delete")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={deleting}
        onOpenChange={(next) => {
          remove.reset()
          setDeleting(next)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("records.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("records.deleteDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          {remove.error && <ProblemAlert problem={toProblem(remove.error)} />}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault()
                remove.mutate(id, {
                  onSuccess: () => {
                    onDeleted()
                    navigate(`/p/${slug}/records`)
                  },
                })
              }}
            >
              {t("records.deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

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

/**
 * The form state of one record: explicit save, optimistic lock with a three-way merge on 409 (WP-024 D7). A restored browser
 * draft is merged the same way when the record was saved since the draft's base (ADR-0024 A3); while the draft offer is open the
 * form is read-only (WP-074 D4).
 */
function EditorBody({
  project,
  schemas,
  record,
}: {
  project: ProjectDetailOut
  schemas: RecordSchemas
  record: RecordOut | null
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const editable = canEdit(project)
  const [formVersion] = useState(project.pinned_profile?.version)
  const [base, setBase] = useState<Base>({
    data: record?.data ?? {},
    updatedAt: record?.updated_at ?? null,
    issues: record?.issues ?? [],
  })
  const [raw, setRaw] = useState<Json>(record?.data ?? {})
  // A new record moves to its own address after the first save; the confirmation comes along in the navigation state.
  const location = useLocation()
  const justCreated = (location.state as { saved?: boolean } | null)?.saved
  const [notice, setNotice] = useState<"saved" | "merged" | null>(justCreated ? "saved" : null)
  useEffect(() => {
    // shown once: a reload must not confirm again
    if (justCreated) navigate(location.pathname, { replace: true, state: null })
  }, [justCreated, location.pathname, navigate])
  const [conflict, setConflict] = useState<{ result: MergeResult; theirs: Base } | null>(null)
  const findings = useRecordFindings(schemas.structure, schemas.conformance, raw)
  const { create, update } = useRecordMutations(project.slug)
  const dirty = JSON.stringify(findings.data) !== JSON.stringify(base.data)
  const guard = useUnsavedChangesGuard(editable && dirty)
  const draftBase = useMemo(
    () => (record && base.updatedAt ? { data: base.data, updatedAt: base.updatedAt } : null),
    [record, base]
  )
  const draft = useRecordDraft(project.slug, record?.id, record?.data, findings.data, draftBase, dirty, editable)
  const saved = (result: RecordOut) => {
    draft.clear()
    setBase({ data: result.data, updatedAt: result.updated_at, issues: result.issues })
    setRaw(result.data)
    setNotice("saved")
  }
  const merge = (from: JsonObject, mine: JsonObject, theirs: Base) => {
    const result = mergeRecords(from, mine, theirs.data, schemas.structure)
    if (result.conflicts.length) setConflict({ result, theirs })
    else accept(result.merged, theirs)
  }
  const stale = (error: unknown) => {
    const current = staleCurrent(error)
    if (current)
      merge(base.data, findings.data, { data: current.data, updatedAt: current.updated_at, issues: base.issues })
  }
  const restore = () => {
    const offer = draft.take()
    if (offer.base && offer.base.updatedAt !== base.updatedAt) merge(offer.base.data, offer.data, base)
    else setRaw(offer.data)
  }
  const accept = (merged: JsonObject, theirs: Base) => {
    setBase(theirs)
    setRaw(merged)
    setConflict(null)
    setNotice("merged")
  }
  const save = () => {
    setNotice(null)
    if (!record) {
      create.mutate(findings.data, {
        onSuccess: (r) => {
          saved(r)
          guard.allow()
          navigate(`/p/${project.slug}/records/${r.id}`, { replace: true, state: { saved: true } })
        },
      })
    } else
      update.mutate(
        { id: record.id, data: findings.data, updatedAt: base.updatedAt! },
        { onSuccess: saved, onError: stale }
      )
  }
  const error = create.error ?? (update.error && !staleCurrent(update.error) ? update.error : null)
  const blocked = findings.errors.size > 0
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{record ? recordTitle(record, t) : t("records.newTitle")}</h2>
        <IssueBadges issues={base.issues} />
        <div className="ml-auto flex items-center gap-2">
          {record && (
            <RecordMenu
              slug={project.slug}
              id={record.id}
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
              disabled={
                blocked || Boolean(draft.offer) || create.isPending || update.isPending || (Boolean(record) && !dirty)
              }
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
      {!editable && <p className="text-sm text-muted-foreground">{t("records.readOnly")}</p>}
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
        onChange={(next) => {
          setRaw(next)
          setNotice(null)
        }}
        errors={findings.errors}
        missing={findings.missing}
        issues={dirty ? [] : base.issues}
        readOnly={!editable || Boolean(draft.offer)}
      />
      {record && <CompletenessCheck slug={project.slug} recordId={record.id} schemas={schemas} />}
      <UnsavedChangesDialog blocker={guard.blocker} />
      {conflict && (
        <MergeDialog
          conflicts={conflict.result.conflicts}
          structure={schemas.structure}
          ui={schemas.ui}
          onResolve={(theirs) => accept(resolveConflicts(conflict.result, theirs), conflict.theirs)}
        />
      )}
    </div>
  )
}

/** A new (no `recordId`) or existing record of a documentation project, with the form of the pinned profile. */
export function RecordEditor({ project, recordId }: { project: ProjectDetailOut; recordId?: string }) {
  const { t } = useTranslation()
  const schemas = useRecordSchemas(project.slug, project.pinned_profile?.version)
  const record = useRecord(project.slug, recordId)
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
        key={recordId ?? "new"}
        project={project}
        schemas={schemas.data}
        record={recordId ? (record.data ?? null) : null}
      />
    </div>
  )
}
