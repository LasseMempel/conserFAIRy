import { useTranslation } from "react-i18next"
import { DownloadIcon } from "lucide-react"
import type { ImportOut } from "@/api/app/types.gen"
import { ImportSummary } from "@/components/imports/import-report"
import { codeCountsOf, movesOf } from "@/components/imports/report-keys"
import { TechnicalDetails } from "@/components/technical-details"
import { Button } from "@/components/ui/button"
import { downloadText, toCsv } from "@/lib/csv"

type Report = Record<string, unknown>
type Imported = ImportOut & { project: NonNullable<ImportOut["project"]> }

/** CSV column names: a data format for other tools, not UI text; `file_code` only when moved entries kept the file's codes. */
const CSV_HEADER = ["old_address", "new_address"]
const CODE_COLUMN = "file_code"

/** Before importing (dry run): how many entries keep their old address as "same as". The notations of a dry run are not kept. */
export function MovedNote({ report }: { report: Report }) {
  const { t } = useTranslation()
  const count = movesOf(report).length
  if (count === 0) return null
  return <p className="text-sm text-muted-foreground">{t("imports.addresses.note", { count })}</p>
}

/**
 * After a check: one plain line when the file's codes repeat (not kept) or have unusual characters (WP-225); `recommend` adds
 * the hint to use conserFAIRy codes too when that choice is offered and codes repeat.
 */
export function CodesNote({ report, recommend }: { report: Report; recommend: boolean }) {
  const { t } = useTranslation()
  const { repeated, unusual } = codeCountsOf(report)
  if (repeated === 0 && unusual === 0) return null
  const parts = [
    repeated > 0 && t("imports.codes.repeated", { count: repeated }),
    repeated > 0 && recommend && t("imports.codes.recommend"),
    unusual > 0 && t("imports.codes.unusual", { count: unusual }),
  ]
  return <p className="text-sm text-muted-foreground">{parts.filter(Boolean).join(" ")}</p>
}

/** The CSV of a move: old → new address, plus the file's code where moved entries kept one. */
function csvOf(report: Report, namespace: string): string {
  const moves = movesOf(report)
  const coded = moves.some((move) => move.file_code)
  const rows = moves.map((move) => [move.old, namespace + move.notation, ...(coded ? [move.file_code ?? ""] : [])])
  return toCsv([[...CSV_HEADER, ...(coded ? [CODE_COLUMN] : [])], ...rows])
}

/** "New addresses" after the import: old → new as a table (technical details) and as a CSV file built in the browser. */
export function NewAddresses({ report, namespace, slug }: { report: Report; namespace: string; slug: string }) {
  const { t } = useTranslation()
  const rows = movesOf(report).map((move) => [move.old, namespace + move.notation])
  if (rows.length === 0) return null
  return (
    <section className="grid gap-2" aria-label={t("imports.addresses.title")}>
      <h3 className="text-sm font-medium">{t("imports.addresses.title")}</h3>
      <p className="text-sm text-muted-foreground">{t("imports.addresses.moved", { count: rows.length })}</p>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => downloadText(`${slug}-addresses.csv`, csvOf(report, namespace))}
        >
          <DownloadIcon />
          {t("imports.addresses.download")}
        </Button>
      </div>
      <TechnicalDetails>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="pr-3 font-normal">{t("imports.addresses.old")}</th>
              <th className="font-normal">{t("imports.addresses.new")}</th>
            </tr>
          </thead>
          <tbody className="font-mono break-all">
            {rows.map(([old, next]) => (
              <tr key={old}>
                <td className="pr-3 align-top">{old}</td>
                <td className="align-top">{next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TechnicalDetails>
    </section>
  )
}

/** After an import that moved entries: the summary and the new addresses stay on screen until the person continues. */
export function ImportedWithAddresses({ result, onContinue }: { result: Imported; onContinue: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-4">
      <ImportSummary report={result.report} done />
      <NewAddresses report={result.report} namespace={result.project.effective_namespace} slug={result.project.slug} />
      <div className="flex justify-end">
        <Button type="button" onClick={onContinue}>
          {t("imports.addresses.continue")}
        </Button>
      </div>
    </div>
  )
}
