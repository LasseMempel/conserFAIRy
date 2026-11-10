import { useTranslation } from "react-i18next"
import { RDF_FORMATS, type RdfFormat } from "@/lib/export-urls"

/** Turtle and JSON-LD download links for one export (record, all records or a release). */
export function RdfDownloads({ url, label }: { url: (format: RdfFormat) => string; label?: string }) {
  const { t } = useTranslation()
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label ?? t("exports.download")}</span>
      {RDF_FORMATS.map((format) => (
        <a key={format} href={url(format)} download className="underline underline-offset-2">{t(`exports.formats.${format}`)}</a>
      ))}
    </span>
  )
}
