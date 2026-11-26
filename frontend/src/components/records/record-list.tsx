import { lazy, Suspense, useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { DownloadMenu } from "@/components/download-menu"
import { CompletenessCheck } from "@/components/records/completeness-check"
import { NewRecordMenu } from "@/components/records/new-record-menu"
import { PinDialog } from "@/components/records/pin-profile"
import { RecordFilters, type Filter } from "@/components/records/record-filters"
import { RecordTable } from "@/components/records/record-table"
import { ViewSwitch } from "@/components/resources/view-switch"
import { Spinner } from "@/components/ui/spinner"
import { useRecords, useRecordSchemas, type IssueFilter } from "@/hooks/use-records"
import { useView } from "@/hooks/use-view"
import { toProblem } from "@/lib/api-errors"
import { projectDownloads } from "@/lib/export-urls"
import { canEdit, canManage } from "@/lib/roles"
import { recordTitle } from "@/lib/records"

// The graph library is loaded only when the graph is shown, so it stays out of the main bundle (WP-085).
const RecordGraph = lazy(() => import("@/components/records/record-graph").then((m) => ({ default: m.RecordGraph })))

/** The table with its completeness check below. */
function TableView({ project, records, total, offset, onOffset }: TableProps) {
  const { t } = useTranslation()
  const schemas = useRecordSchemas(project.slug, project.pinned_profile?.version)
  const labels = Object.fromEntries(records.map((record) => [record.id, recordTitle(record, t)]))
  return (
    <>
      <RecordTable project={project} records={records} total={total} offset={offset} onOffset={onOffset} />
      <CompletenessCheck slug={project.slug} schemas={schemas.data} labels={labels} />
    </>
  )
}
type TableProps = {
  project: ProjectDetailOut
  records: RecordOut[]
  total: number
  offset: number
  onOffset: (offset: number) => void
}

/** The records of a documentation project as a table with their kind and hints (replaced ones on request, WP-163), or as a graph
 * (WP-231, table first: D2, remembered per project) that starts on the most recently changed record (D1; the list is ordered by it).
 * One main action ("New <default class>") once a form version is chosen, the other class forms in a menu (WP-135). */
export function RecordList({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const [view, setView] = useView("records", project.slug)
  const [filter, setFilter] = useState<Filter>("all")
  const [offset, setOffset] = useState(0)
  const [replaced, setReplaced] = useState(false)
  const records = useRecords(project.slug, filter === "all" ? undefined : (filter as IssueFilter), offset, replaced)
  const items = records.data?.items ?? []
  const first = items.find((record) => record.status === "active")
  const start = first ? { slug: project.slug, localId: first.id, label: recordTitle(first, t) } : null
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ViewSwitch kind="records" value={view} onChange={setView} />
        {view === "table" && (
          <RecordFilters
            filter={filter}
            onFilter={(next) => {
              setFilter(next)
              setOffset(0)
            }}
            replaced={replaced}
            onReplaced={(next) => {
              setReplaced(next)
              setOffset(0)
            }}
          />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <DownloadMenu
              label={t("exports.downloadAll")}
              downloads={projectDownloads(project.kind, project.slug, t)}
            />
          )}
          {canEdit(project) && project.pinned_profile && <NewRecordMenu project={project} />}
        </div>
      </div>
      {!project.pinned_profile && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
          <span>{t("records.noPin")}</span>
          {canManage(project) && <PinDialog project={project} />}
        </div>
      )}
      {records.isLoading && <Spinner aria-label={t("common.loading")} />}
      {records.error && <ProblemAlert problem={toProblem(records.error)} />}
      {records.data && !items.length && <p className="text-sm text-muted-foreground">{t("records.empty")}</p>}
      {items.length > 0 && view === "table" && (
        <TableView
          project={project}
          records={items}
          total={records.data?.count ?? 0}
          offset={offset}
          onOffset={setOffset}
        />
      )}
      {items.length > 0 && view === "graph" && (
        <Suspense fallback={<Spinner aria-label={t("common.loading")} />}>
          <RecordGraph project={project} start={start} />
        </Suspense>
      )}
    </div>
  )
}
