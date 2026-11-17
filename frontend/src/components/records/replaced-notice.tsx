import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { RecordOut } from "@/api/app/types.gen"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useRecord } from "@/hooks/use-records"
import { recordTitle } from "@/lib/records"

/** Why a record cannot be edited here: it was replaced (`ReplacedNotice`), or the user may only read it. */
export function ReadOnlyNote({ slug, record }: { slug: string; record: RecordOut | null }) {
  const { t } = useTranslation()
  if (record?.status === "deprecated") return <ReplacedNotice slug={slug} record={record} />
  return <p className="text-sm text-muted-foreground">{t("records.readOnly")}</p>
}

/** A replaced record (WP-141 D3, WP-163): "Replaced by <name>", a link to the record that replaces it. */
function ReplacedNotice({ slug, record }: { slug: string; record: RecordOut }) {
  const { t } = useTranslation()
  const ref = (record.replaced_by as { ref?: unknown } | null | undefined)?.ref
  const next = useRecord(slug, typeof ref === "string" ? ref : undefined)
  return (
    <Alert>
      <AlertDescription role="status" className="flex flex-wrap gap-1">
        {typeof ref === "string" ? (
          <>
            <span>{t("records.replaced.by")}</span>
            <Link to={`/p/${slug}/records/${ref}`} className="underline underline-offset-2">
              {next.data ? recordTitle(next.data, t) : t("records.replaced.next")}
            </Link>
          </>
        ) : (
          <span>{t("records.replaced.other")}</span>
        )}
      </AlertDescription>
    </Alert>
  )
}
