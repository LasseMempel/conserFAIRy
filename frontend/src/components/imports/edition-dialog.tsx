import { useState } from "react"
import { useTranslation } from "react-i18next"
import { FileField } from "@/components/imports/import-flow"
import { ImportReport } from "@/components/imports/import-report"
import { ProblemAlert } from "@/components/problem-alert"
import { TechnicalDetails } from "@/components/technical-details"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { LangText } from "@/components/values/lang-text"
import { useEdition, type ImportKind } from "@/hooks/use-import"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"

type Part = { total: number; samples: { id: string; label: Record<string, string> }[] }
type Edition = { version: string; added: Part; changed: Part; reactivated: Part; removed: Part; unchanged: number }

/** The plain summary of an edition check: counts, then the names of new and no longer included entries. */
function EditionSummary({ edition }: { edition: Edition }) {
  const { t } = useTranslation()
  const names = (part: Part, title: string) =>
    part.samples.length > 0 && (
      <p>
        <span className="font-medium">{title}</span>{" "}
        {part.samples.map((s, i) => (
          <span key={s.id}>
            {i > 0 && ", "}
            <LangText value={s.label} />
          </span>
        ))}
        {part.total > part.samples.length && ` ${t("importReport.more", { count: part.total - part.samples.length })}`}
      </p>
    )
  return (
    <div className="grid gap-1 rounded-md border bg-card p-3 text-sm">
      <p className="font-medium">
        {t("edition.summary", {
          version: edition.version,
          added: edition.added.total,
          changed: edition.changed.total,
          removed: edition.removed.total,
          reactivated: edition.reactivated.total,
          unchanged: edition.unchanged,
        })}
      </p>
      {names(edition.added, t("edition.newOnes"))}
      {names(edition.removed, t("edition.removedOnes"))}
      {edition.removed.total > 0 && <p className="text-muted-foreground">{t("edition.removedNote")}</p>}
    </div>
  )
}

/** "Upload newer edition" for owners of a frozen vocabulary or ontology (WP-098): check the file (dry run), read the summary, add it. */
export function EditionDialog({ slug, kind }: { slug: string; kind: ImportKind }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [version, setVersion] = useState("")
  const [edition, setEdition] = useState<{ report: Record<string, unknown>; edition: Edition } | null>(null)
  const mutation = useEdition(slug)
  const problem = mutation.error ? toProblem(mutation.error) : null
  const shown = problem ? withoutFields(problem, ["version"]) : null
  const changed = () => {
    setEdition(null)
    mutation.reset()
  }
  const check = () =>
    mutation.mutate(
      { file: file!, version, dryRun: true },
      {
        onSuccess: ({ report }) => {
          const found = report.edition as Edition
          setEdition({ report, edition: found })
          setVersion(found.version)
        },
      }
    )
  const run = () =>
    mutation.mutate(
      { file: file!, version, dryRun: false },
      {
        onSuccess: () => {
          setOpen(false)
          changed()
        },
      }
    )
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        changed()
        setFile(null)
        setVersion("")
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">{t("edition.open")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("edition.title")}</DialogTitle>
          <DialogDescription>{t("edition.description")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <FileField
            kind={kind}
            onFile={(next) => {
              setFile(next)
              changed()
            }}
          />
          <div className="grid gap-1">
            <Label htmlFor="edition-version">{t("edition.version")}</Label>
            <Input
              id="edition-version"
              value={version}
              aria-invalid={Boolean(problem?.fields.version)}
              onChange={(e) => {
                setVersion(e.target.value)
                changed()
              }}
            />
            <p className={problem?.fields.version ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {problem?.fields.version ?? t("edition.versionHint")}
            </p>
          </div>
          {shown && needsAlert(shown) && <ProblemAlert problem={shown} />}
          {edition && (
            <section className="grid gap-2" aria-label={t("imports.reportTitle")}>
              <EditionSummary edition={edition.edition} />
              <TechnicalDetails label={t("imports.fullReport")}>
                <ImportReport report={edition.report} />
              </TechnicalDetails>
            </section>
          )}
          <div className="flex justify-end gap-2">
            {mutation.isPending && <Spinner />}
            {edition ? (
              <Button type="button" onClick={run} disabled={mutation.isPending}>
                {t("edition.import")}
              </Button>
            ) : (
              <Button type="button" onClick={check} disabled={!file || mutation.isPending}>
                {t("imports.check")}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
