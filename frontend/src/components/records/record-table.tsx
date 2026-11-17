import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import { IssueBadges } from "@/components/records/issue-badges"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PAGE_SIZE } from "@/hooks/use-records"
import { classLabel, formOfType } from "@/lib/record-classes"
import { recordTitle } from "@/lib/records"

/** One page of records with their kind (class form, WP-135), hints and dates; each name opens the record's page. */
function RecordRow({ project, record }: { project: ProjectDetailOut; record: RecordOut }) {
  const { t, i18n } = useTranslation()
  const form = formOfType(project, record.type)
  return (
    <TableRow>
      <TableCell>
        <Link to={`/p/${project.slug}/records/${record.id}`} className="underline underline-offset-2">
          {recordTitle(record, t)}
        </Link>
        {record.status === "deprecated" && (
          <Badge variant="outline" className="ml-2">
            {t("records.replaced.badge")}
          </Badge>
        )}
      </TableCell>
      <TableCell>{form ? classLabel(form, i18n.language) : t("common.none")}</TableCell>
      <TableCell>
        <IssueBadges issues={record.issues} />
      </TableCell>
      <TableCell>{new Date(record.updated_at).toLocaleString(i18n.language)}</TableCell>
      <TableCell>{record.created_by ?? t("common.none")}</TableCell>
    </TableRow>
  )
}

/** The records table with paging (`offset` of `total`, `PAGE_SIZE` per page). */
export function RecordTable({
  project,
  records,
  total,
  offset,
  onOffset,
}: {
  project: ProjectDetailOut
  records: RecordOut[]
  total: number
  offset: number
  onOffset: (offset: number) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("records.label")}</TableHead>
            <TableHead>{t("records.kind")}</TableHead>
            <TableHead>{t("records.issues")}</TableHead>
            <TableHead>{t("records.updated")}</TableHead>
            <TableHead>{t("records.createdBy")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((record) => (
            <RecordRow key={record.id} project={project} record={record} />
          ))}
        </TableBody>
      </Table>
      {total > PAGE_SIZE && (
        <div className="flex items-center gap-2 text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={offset === 0}
            onClick={() => onOffset(Math.max(0, offset - PAGE_SIZE))}
          >
            {t("records.previous")}
          </Button>
          <span>{t("records.page", { from: offset + 1, to: Math.min(offset + PAGE_SIZE, total), total })}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={offset + PAGE_SIZE >= total}
            onClick={() => onOffset(offset + PAGE_SIZE)}
          >
            {t("records.next")}
          </Button>
        </div>
      )}
    </>
  )
}
