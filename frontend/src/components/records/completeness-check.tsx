import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { recordShaclOptions, recordsShaclOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ShaclResult } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { langText, nodeAt } from "@/components/record-form/schema"
import { TechnicalDetails } from "@/components/technical-details"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { RecordSchemas } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { pointerPath } from "@/lib/export-urls"
import { shortUri } from "@/lib/urls"
import { cn } from "@/lib/utils"

/** The field's label from the form; the technical path only when the form has no label for it. */
function fieldLabel(result: ShaclResult, schemas: RecordSchemas | undefined, lang: string): string {
  if (result.pointer && schemas) {
    const title = langText(nodeAt(schemas.structure, schemas.ui, pointerPath(result.pointer)).ui["ui:title"], lang)
    if (title) return title
  }
  return result.path ? shortUri(result.path) : "—"
}

function goTo(pointer: string) {
  document
    .querySelector(`[data-pointer="${CSS.escape(pointer)}"]`)
    ?.scrollIntoView({ behavior: "smooth", block: "center" })
}

function groupByRecord(results: ShaclResult[]): [string, ShaclResult[]][] {
  const groups = new Map<string, ShaclResult[]>()
  for (const result of results) groups.set(result.record ?? "", [...(groups.get(result.record ?? "") ?? []), result])
  return [...groups]
}

type Props = { slug: string; recordId?: string; schemas?: RecordSchemas; labels?: Record<string, string> }

/** Results of one record: severity in words, field label, a way to the field; SHACL messages and paths in the technical panel. */
function RecordResults({
  slug,
  recordId,
  schemas,
  labels,
  record,
  results,
}: Props & { record: string; results: ShaclResult[] }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="grid gap-2 rounded-md border bg-card p-3">
      {!recordId &&
        (record ? (
          <Link to={`/p/${slug}/records/${record}`} className="font-medium underline-offset-2 hover:underline">
            {labels?.[record] ?? t("records.untitled", { id: record.slice(0, 8) })}
          </Link>
        ) : (
          <span className="font-medium">{t("completeness.project")}</span>
        ))}
      <ul className="grid gap-1 text-sm">
        {results.map((result, index) => (
          <li key={index} className="flex flex-wrap items-baseline gap-2">
            <span
              className={cn(
                "text-xs font-semibold",
                result.severity === "violation" ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {t(`completeness.severities.${result.severity}`)}
            </span>
            {recordId && result.pointer ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                onClick={() => goTo(result.pointer!)}
              >
                {fieldLabel(result, schemas, i18n.language)}
              </Button>
            ) : (
              <span>{fieldLabel(result, schemas, i18n.language)}</span>
            )}
          </li>
        ))}
      </ul>
      <TechnicalDetails rows={[{ label: t("completeness.record"), value: record || undefined, mono: true }]}>
        <ul className="grid gap-2 text-xs">
          {results.map((result, index) => (
            <li key={index} className="grid gap-0.5">
              <span className="font-mono break-all">{result.path}</span>
              <span className="break-words text-muted-foreground">{result.message}</span>
            </li>
          ))}
        </ul>
      </TechnicalDetails>
    </div>
  )
}

/**
 * The completeness check (ADR-0010, ADR-0023): the record's linked data checked against the form's rules (SHACL), on demand, for one saved
 * record or all records of the project. It never blocks saving or downloading.
 */
export function CompletenessCheck(props: Props) {
  const { slug, recordId } = props
  const { t } = useTranslation()
  const [requested, setRequested] = useState(false)
  const one = useQuery({
    ...recordShaclOptions({ path: { slug, record_id: recordId ?? "" } }),
    enabled: requested && Boolean(recordId),
    staleTime: 0,
  })
  const all = useQuery({ ...recordsShaclOptions({ path: { slug } }), enabled: requested && !recordId, staleTime: 0 })
  const report = recordId ? one : all
  return (
    <section aria-labelledby="completeness-h" className="grid gap-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="completeness-h" className="text-sm font-semibold">
          {t("completeness.title")}
        </h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={report.isFetching}
          onClick={() => (requested ? report.refetch() : setRequested(true))}
        >
          {requested
            ? t("completeness.recheck")
            : recordId
              ? t("completeness.checkRecord")
              : t("completeness.checkAll")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {recordId ? t("completeness.savedVersion") : t("completeness.allRecords")}
      </p>
      {report.isFetching && <Spinner aria-label={t("common.loading")} />}
      {report.error && <ProblemAlert problem={toProblem(report.error)} />}
      {report.data &&
        !report.isFetching &&
        (report.data.conforms && !report.data.results.length ? (
          <p role="status" className="text-sm">
            {t("completeness.conforms")}
          </p>
        ) : (
          <>
            <p role="status" className="text-sm">
              {t("completeness.results", { count: report.data.results.length })}
            </p>
            {groupByRecord(report.data.results).map(([record, results]) => (
              <RecordResults key={record} {...props} record={record} results={results} />
            ))}
          </>
        ))}
    </section>
  )
}
