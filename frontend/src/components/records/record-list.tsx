import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { DownloadMenu } from "@/components/download-menu"
import { CompletenessCheck } from "@/components/records/completeness-check"
import { NewRecordMenu } from "@/components/records/new-record-menu"
import { PinDialog } from "@/components/records/pin-profile"
import { RecordTable } from "@/components/records/record-table"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { useRecords, useRecordSchemas, type IssueFilter } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { linkedDataDownloads, projectExportUrl } from "@/lib/export-urls"
import { canEdit, canManage } from "@/lib/roles"
import { recordTitle } from "@/lib/records"

const FILTERS = ["all", "warning", "info", "none"] as const
type Filter = (typeof FILTERS)[number]

/** The records of a documentation project with their kind and hints (replaced ones on request, WP-163); one main action ("New <default class>") once a form
 * version is chosen, the other class forms in a menu (WP-135). */
export function RecordList({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<Filter>("all")
  const [offset, setOffset] = useState(0)
  const [replaced, setReplaced] = useState(false)
  const records = useRecords(project.slug, filter === "all" ? undefined : (filter as IssueFilter), offset, replaced)
  const total = records.data?.count ?? 0
  const schemas = useRecordSchemas(project.slug, project.pinned_profile?.version)
  const labels = Object.fromEntries((records.data?.items ?? []).map((record) => [record.id, recordTitle(record, t)]))
  const hasRecords = Boolean(records.data?.items.length)
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <Label htmlFor="record-filter">{t("records.filter.label")}</Label>
          <Select
            value={filter}
            onValueChange={(next) => {
              setFilter(next as Filter)
              setOffset(0)
            }}
          >
            <SelectTrigger id="record-filter" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map((f) => (
                <SelectItem key={f} value={f}>
                  {t(`records.filter.${f}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Label className="flex items-center gap-2 self-center text-sm font-normal">
          <Checkbox
            checked={replaced}
            onCheckedChange={(next) => {
              setReplaced(next === true)
              setOffset(0)
            }}
          />
          {t("records.filter.replaced")}
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          {hasRecords && (
            <DownloadMenu
              label={t("exports.downloadAll")}
              downloads={linkedDataDownloads((format) => projectExportUrl(project.slug, format), t)}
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
      {records.data && !records.data.items.length && (
        <p className="text-sm text-muted-foreground">{t("records.empty")}</p>
      )}
      {records.data && records.data.items.length > 0 && (
        <>
          <RecordTable
            project={project}
            records={records.data.items}
            total={total}
            offset={offset}
            onOffset={setOffset}
          />
          <CompletenessCheck slug={project.slug} schemas={schemas.data} labels={labels} />
        </>
      )}
    </div>
  )
}
