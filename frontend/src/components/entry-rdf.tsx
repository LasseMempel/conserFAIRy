import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { useEntryRdf } from "@/hooks/use-entry-rdf"
import { toProblem } from "@/lib/api-errors"
import { entryRdfUrl, linkedDataDownloads, type EntryTarget } from "@/lib/export-urls"

/**
 * The RDF of one term, class, property or record (WP-212), for "Technical details" only (ADR-0023): its Turtle read-only as
 * plain text (React encodes it, never HTML) and a download per format. Mounted only while the panel is open, so it loads then.
 */
export function EntryRdf({ slug, entry }: { slug: string; entry: EntryTarget }) {
  const { t } = useTranslation()
  const rdf = useEntryRdf(slug, entry)
  const downloads = linkedDataDownloads((format) => entryRdfUrl(slug, entry, format), t)
  return (
    <section className="grid gap-2" aria-label={t("exports.entryRdf")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
        <h4 className="font-medium text-muted-foreground">{t("exports.entryRdf")}</h4>
        {downloads.map((download) => (
          <a key={download.href} href={download.href} download className="underline underline-offset-2">
            {t("exports.downloadAs", { what: download.label })}
          </a>
        ))}
      </div>
      {rdf.isLoading && <Spinner aria-label={t("common.loading")} />}
      {rdf.error && <ProblemAlert problem={toProblem(rdf.error)} />}
      {rdf.text && (
        <pre className="max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre">
          {rdf.text}
        </pre>
      )}
    </section>
  )
}
