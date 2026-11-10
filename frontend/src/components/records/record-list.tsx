import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { Issue, ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { RdfDownloads } from "@/components/records/rdf-downloads"
import { ShaclReport } from "@/components/records/shacl-report"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PAGE_SIZE, useRecords, type IssueFilter } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { projectExportUrl } from "@/lib/export-urls"
import { canEdit } from "@/lib/roles"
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

/** The records of a documentation project with their hints; editors start new records once a profile is pinned. */
export function RecordList({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  const [filter, setFilter] = useState<Filter>("all")
  const [offset, setOffset] = useState(0)
  const records = useRecords(project.slug, filter === "all" ? undefined : (filter as IssueFilter), offset)
  const total = records.data?.count ?? 0
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <Label htmlFor="record-filter">{t("records.filter.label")}</Label>
          <Select value={filter} onValueChange={(next) => { setFilter(next as Filter); setOffset(0) }}>
            <SelectTrigger id="record-filter" className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{FILTERS.map((f) => <SelectItem key={f} value={f}>{t(`records.filter.${f}`)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {canEdit(project) && (project.pinned_profile ? (
          <Button asChild><Link to={`/p/${project.slug}/records/new`}>{t("records.new")}</Link></Button>
        ) : <Button disabled>{t("records.new")}</Button>)}
      </div>
      {!project.pinned_profile && <p className="text-sm text-muted-foreground">{t("records.noPin")}</p>}
      {records.isLoading && <Spinner aria-label={t("common.loading")} />}
      {records.error && <ProblemAlert problem={toProblem(records.error)} />}
      {records.data && !records.data.items.length && <p className="text-sm text-muted-foreground">{t("records.empty")}</p>}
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
                    <Link to={`/p/${project.slug}/records/${record.id}`} className="underline underline-offset-2">{recordTitle(record, t)}</Link>
                  </TableCell>
                  <TableCell><IssueBadges issues={record.issues} /></TableCell>
                  <TableCell>{new Date(record.updated_at).toLocaleString(i18n.language)}</TableCell>
                  <TableCell>{record.created_by ?? t("common.none")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <RdfDownloads url={(format) => projectExportUrl(project.slug, format)} label={t("exports.downloadAll")} />
          {total > PAGE_SIZE && (
            <div className="flex items-center gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{t("records.previous")}</Button>
              <span>{t("records.page", { from: offset + 1, to: Math.min(offset + PAGE_SIZE, total), total })}</span>
              <Button variant="outline" size="sm" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("records.next")}</Button>
            </div>
          )}
          <ShaclReport slug={project.slug} />
        </>
      )}
    </div>
  )
}
