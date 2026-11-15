import type { TFunction } from "i18next"
import { useTranslation } from "react-i18next"
import { TriangleAlertIcon } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ExternalLink } from "@/components/values/external-link"
import { UriOverlapNotice } from "@/components/projects/uri-overlap-notice"
import { isReportKey, LIST_LIMIT, TOTAL_SUFFIX } from "@/components/imports/report-keys"
import { licenseName } from "@/lib/licenses"
import { safeHttpUrl } from "@/lib/urls"

type Report = Record<string, unknown>
const MAX_DEPTH = 4

function KeyLabel({ name }: { name: string }) {
  const { t } = useTranslation()
  return <>{isReportKey(name) ? t(`importReport.keys.${name}`) : name}</>
}

function Scalar({ value }: { value: unknown }) {
  const { t } = useTranslation()
  if (value === null || value === undefined || value === "")
    return <span className="text-muted-foreground">{t("common.none")}</span>
  if (typeof value === "boolean") return <>{value ? t("common.yes") : t("common.no")}</>
  const text = typeof value === "string" || typeof value === "number" ? String(value) : JSON.stringify(value)
  return safeHttpUrl(text) ? <ExternalLink href={text} /> : <span className="break-words">{text}</span>
}

function ListValue({ items, total, depth }: { items: unknown[]; total?: number; depth: number }) {
  const { t } = useTranslation()
  if (items.length === 0) return <span className="text-muted-foreground">{t("common.none")}</span>
  const shown = items.slice(0, LIST_LIMIT)
  const more = (total ?? items.length) - shown.length
  return (
    <ul className="list-disc space-y-1 pl-4">
      {shown.map((item, index) => (
        <li key={index}>
          <Value value={item} depth={depth + 1} />
        </li>
      ))}
      {more > 0 && <li className="text-muted-foreground">{t("importReport.more", { count: more })}</li>}
    </ul>
  )
}

function Value({ value, depth, total }: { value: unknown; depth: number; total?: number }) {
  if (depth > MAX_DEPTH) return <Scalar value={JSON.stringify(value)} />
  if (Array.isArray(value)) return <ListValue items={value} total={total} depth={depth} />
  if (value && typeof value === "object") return <Entries report={value as Report} depth={depth + 1} />
  return <Scalar value={value} />
}

function Entries({ report, depth }: { report: Report; depth: number }) {
  const { t } = useTranslation()
  const keys = Object.keys(report).filter((key) => !key.endsWith(TOTAL_SUFFIX))
  if (keys.length === 0) return <span className="text-muted-foreground">{t("common.none")}</span>
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1 text-sm">
      {keys.map((key) =>
        key === "warning" ? (
          <Alert key={key} className="col-span-2">
            <TriangleAlertIcon />
            <AlertDescription>
              <Scalar value={report[key]} />
            </AlertDescription>
          </Alert>
        ) : (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">
              <KeyLabel name={key} />
            </dt>
            <dd>
              <Value value={report[key]} depth={depth} total={report[key + TOTAL_SUFFIX] as number | undefined} />
            </dd>
          </div>
        )
      )}
    </dl>
  )
}

/**
 * An import report (WP-014/015/016) of any kind: known keys get labels, lists are cut at {@link LIST_LIMIT} with
 * "… and N more" (using the backend's `_total` counts), URIs become safe links, everything else is plain text.
 */
export function ImportReport({ report }: { report: Report }) {
  return <Entries report={report} depth={0} />
}

/** Report entries that are notes for the reader (dropped, ignored or unsupported content), counted for the summary line. */
const NOTE_KEYS = [
  "dropped_literal_links",
  "unknown_predicates",
  "ignored_axioms",
  "ignored_subjects",
  "unsupported",
  "properties_outside_ontology",
  "bindings_without_source",
  "literals_without_language",
  "properties_without_domain",
  "properties_without_range",
  "notes",
  "shortened_texts",
] as const

type ImportEntry = { status?: string; project?: string; version?: string }

/** Imports that resolved to another version than the file names (WP-120): the version used, in plain words. */
function OtherVersions({ imports }: { imports: unknown }) {
  const { t } = useTranslation()
  const other = (Array.isArray(imports) ? (imports as ImportEntry[]) : []).filter(
    (entry) => entry.status === "other_version"
  )
  return other.map((entry) => (
    <p key={entry.project} className="text-muted-foreground">
      {t("importSummary.otherVersion", { project: entry.project, version: entry.version })}
    </p>
  ))
}

function count(value: unknown, total: unknown): number {
  if (typeof total === "number") return total
  if (Array.isArray(value)) return value.length
  if (typeof value === "number") return value
  if (value && typeof value === "object")
    return Object.values(value).reduce<number>((sum, v) => sum + count(v, undefined), 0)
  return 0
}

/** What a report brings in, in plain words: "1024 terms", "30 classes and 41 properties", "150 fields in 29 sections". */
function contentLine(report: Report, t: TFunction): string {
  const n = (key: string) => count(report[key], undefined)
  if ("concepts" in report) return t("importSummary.terms", { count: n("concepts") })
  if ("fields" in report) return t("importSummary.fields", { count: n("fields"), sections: n("sections") })
  if ("classes" in report)
    return t("importSummary.classes", {
      count: n("classes"),
      properties: n("object_properties") + n("datatype_properties"),
    })
  return ""
}

/**
 * The plain summary of an import report (ADR-0023): what comes in, how many notes, and the license with a reminder to check it.
 * The full report belongs in the technical details.
 */
export function ImportSummary({ report, done = false }: { report: Report; done?: boolean }) {
  const { t } = useTranslation()
  const notes = NOTE_KEYS.reduce((sum, key) => sum + count(report[key], report[key + TOTAL_SUFFIX]), 0)
  const license = report.license as { found?: string } | undefined
  const found = license?.found && license.found !== "unknown" ? license.found : null // the importer reports a missing license as "unknown"
  const what = [contentLine(report, t), notes ? t("importSummary.notes", { count: notes }) : ""]
    .filter(Boolean)
    .join(", ")
  return (
    <div className="grid gap-1 rounded-md border bg-card p-3 text-sm">
      <p className="font-medium">{t(done ? "importSummary.done" : "importSummary.ready", { what })}</p>
      {license &&
        (found ? (
          <p className="text-muted-foreground">
            {t("importSummary.license")} <ExternalLink href={found}>{licenseName(found)}</ExternalLink>
          </p>
        ) : (
          <p className="text-muted-foreground">{t("importSummary.noLicense")}</p>
        ))}
      <OtherVersions imports={report.imports} />
      <UriOverlapNotice warnings={report.warnings} />
    </div>
  )
}
