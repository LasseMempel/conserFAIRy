import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { Issue, ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { DownloadMenu } from "@/components/download-menu"
import { CompletenessCheck } from "@/components/records/completeness-check"
import { PinDialog } from "@/components/records/pin-profile"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PAGE_SIZE, useRecords, useRecordSchemas, type IssueFilter } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { linkedDataDownloads, projectExportUrl } from "@/lib/export-urls"
import { canEdit, canManage } from "@/lib/roles"
import { recordTitle } from "@/lib/records"

const FILTERS = ["all", "warning", "info", "none"] as const
type Filter = (typeof FILTERS)[number]

/** Warning and note counts of a record's stored issues (ADR-0017). */
export function IssueBadges({ issues }: { issues: Issue[] }) {
  const { t } = useTranslation()
  const warnings = issues.filter((i) => i.level === "warning").length
  const infos = issues.length - warnings
  return (
    <span className="flex flex-wrap gap-1">
      {warnings > 0 && <Badge variant="destructive">{t("records.warnings", { count: warnings })}</Badge>}
      {infos > 0 && <Badge variant="secondary">{t("records.infos", { count: infos })}</Badge>}
    </span>
  )
}

/** The records of a documentation project with their hints; one main action ("New record") once a form version is chosen. */
export function RecordList({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  const [filter, setFilter] = useState<Filter>("all")
  const [offset, setOffset] = useState(0)
  const records = useRecords(project.slug, filter === "all" ? undefined : (filter as IssueFilter), offset)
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
        <div className="flex flex-wrap items-center gap-2">
          {hasRecords && (
            <DownloadMenu
              label={t("exports.downloadAll")}
              downloads={linkedDataDownloads((format) => projectExportUrl(project.slug, format), t)}
            />
          )}
          {canEdit(project) && project.pinned_profile && (
            <Button asChild>
              <Link to={`/p/${project.slug}/records/new`}>{t("records.new")}</Link>
            </Button>
          )}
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("records.label")}</TableHead>
                <TableHead>{t("records.issues")}</TableHead>
                <TableHead>{t("records.updated")}</TableHead>
                <TableHead>{t("records.createdBy")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.data.items.map((record) => (
                <TableRow key={record.id}>
                  <TableCell>
                    <Link to={`/p/${project.slug}/records/${record.id}`} className="underline underline-offset-2">
                      {recordTitle(record, t)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <IssueBadges issues={record.issues} />
                  </TableCell>
                  <TableCell>{new Date(record.updated_at).toLocaleString(i18n.language)}</TableCell>
                  <TableCell>{record.created_by ?? t("common.none")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {total > PAGE_SIZE && (
            <div className="flex items-center gap-2 text-sm">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                {t("records.previous")}
              </Button>
              <span>{t("records.page", { from: offset + 1, to: Math.min(offset + PAGE_SIZE, total), total })}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                {t("records.next")}
              </Button>
            </div>
          )}
          <CompletenessCheck slug={project.slug} schemas={schemas.data} labels={labels} />
        </>
      )}
    </div>
  )
}
