import { useTranslation } from "react-i18next"
import { TriangleAlertIcon } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ExternalLink } from "@/components/values/external-link"
import { isReportKey, LIST_LIMIT, TOTAL_SUFFIX } from "@/components/imports/report-keys"
import { safeHttpUrl } from "@/lib/urls"

type Report = Record<string, unknown>
const MAX_DEPTH = 4

function KeyLabel({ name }: { name: string }) {
  const { t } = useTranslation()
  return <>{isReportKey(name) ? t(`importReport.keys.${name}`) : name}</>
}

function Scalar({ value }: { value: unknown }) {
  const { t } = useTranslation()
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">{t("common.none")}</span>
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
        ),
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
