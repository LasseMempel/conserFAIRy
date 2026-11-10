import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { recordShaclOptions, recordsShaclOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ShaclResult } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { langText, nodeAt } from "@/components/record-form/schema"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { RecordSchemas } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { pointerPath } from "@/lib/export-urls"
import { shortUri } from "@/lib/urls"

const VARIANT = { violation: "destructive", warning: "secondary", info: "outline" } as const

function fieldLabel(result: ShaclResult, schemas: RecordSchemas | undefined, lang: string): string {
  if (result.pointer && schemas) {
    const title = langText(nodeAt(schemas.structure, schemas.ui, pointerPath(result.pointer)).ui["ui:title"], lang)
    if (title) return title
  }
  return result.path ? shortUri(result.path) : "—"
}

function goTo(pointer: string) {
  document.querySelector(`[data-pointer="${CSS.escape(pointer)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })
}

/**
 * The SHACL report of the exported RDF against the pinned profile's shapes (ADR-0010), computed on demand: of one saved record, or of
 * all records of the project. A violation never blocks saving or export.
 */
export function ShaclReport({ slug, recordId, schemas }: { slug: string; recordId?: string; schemas?: RecordSchemas }) {
  const { t, i18n } = useTranslation()
  const [requested, setRequested] = useState(false)
  const one = useQuery({ ...recordShaclOptions({ path: { slug, record_id: recordId ?? "" } }), enabled: requested && Boolean(recordId), staleTime: 0 })
  const all = useQuery({ ...recordsShaclOptions({ path: { slug } }), enabled: requested && !recordId, staleTime: 0 })
  const report = recordId ? one : all
  return (
    <section aria-labelledby="shacl-report-h" className="grid gap-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 id="shacl-report-h" className="text-sm font-semibold">{t("shacl.title")}</h3>
        <Button type="button" size="sm" variant="outline" disabled={report.isFetching}
          onClick={() => (requested ? report.refetch() : setRequested(true))}>
          {requested ? t("shacl.recheck") : t("shacl.check")}
        </Button>
        <span className="text-xs text-muted-foreground">{recordId ? t("shacl.savedVersion") : t("shacl.allRecords")}</span>
      </div>
      {report.isFetching && <Spinner aria-label={t("common.loading")} />}
      {report.error && <ProblemAlert problem={toProblem(report.error)} />}
      {report.data && !report.isFetching && (report.data.conforms && !report.data.results.length ? (
        <p role="status" className="text-sm">{t("shacl.conforms")}</p>
      ) : (
        <>
          <p role="status" className="text-sm">{t("shacl.results", { count: report.data.results.length })}</p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("shacl.severity")}</TableHead>
                {!recordId && <TableHead>{t("shacl.record")}</TableHead>}
                <TableHead>{t("shacl.field")}</TableHead>
                <TableHead>{t("shacl.message")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.data.results.map((result, index) => (
                <TableRow key={index}>
                  <TableCell><Badge variant={VARIANT[result.severity]}>{t(`shacl.severities.${result.severity}`)}</Badge></TableCell>
                  {!recordId && (
                    <TableCell>{result.record
                      ? <Link to={`/p/${slug}/records/${result.record}`} className="font-mono underline underline-offset-2">{result.record.slice(0, 8)}</Link>
                      : t("common.none")}</TableCell>
                  )}
                  <TableCell>
                    {recordId && result.pointer ? (
                      <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => goTo(result.pointer!)}>
                        {fieldLabel(result, schemas, i18n.language)}
                      </Button>
                    ) : fieldLabel(result, schemas, i18n.language)}
                  </TableCell>
                  <TableCell className="text-xs break-words">{result.message}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      ))}
    </section>
  )
}
