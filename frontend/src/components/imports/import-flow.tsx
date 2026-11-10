import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ImportOut } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { ImportReport } from "@/components/imports/import-report"
import { INITIAL_ANSWERS, modeOf, namespaceOf, type ModeAnswers } from "@/components/imports/import-mode"
import { ModeQuestions } from "@/components/imports/mode-questions"
import { useImport, type ImportKind } from "@/hooks/use-import"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { isValidSlug, slugFromFileName } from "@/lib/slug"

type Visibility = "private" | "public"
type Imported = ImportOut & { project: NonNullable<ImportOut["project"]> }

function FileField({ kind, onFile }: { kind: ImportKind; onFile: (file: File | null) => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-1">
      <Label htmlFor={`import-file-${kind}`}>{t("imports.file")}</Label>
      <Input id={`import-file-${kind}`} type="file" accept=".ttl,.jsonld,.json,.rdf,.owl,.xml"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      <p className="text-xs text-muted-foreground">{t("imports.fileHint")}</p>
    </div>
  )
}

function SlugField({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const invalid = value !== "" && !isValidSlug(value)
  const message = error ?? (invalid ? t("projects.slugInvalid") : undefined)
  return (
    <div className="grid gap-1">
      <Label htmlFor="import-slug">{t("projects.slug")}</Label>
      <Input id="import-slug" value={value} aria-invalid={Boolean(message)} onChange={(e) => onChange(e.target.value)} />
      <p className={message ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{message ?? t("projects.slugHint")}</p>
    </div>
  )
}

/**
 * One import of a vocabulary, ontology or profile file: choose file, slug, visibility and mode (ADR-0020), check the file
 * (dry run, nothing is stored) and, after reading the report, import it. Any change requires a new check.
 */
export function ImportFlow({ kind, onImported }: { kind: ImportKind; onImported: (result: Imported) => void }) {
  const { t } = useTranslation()
  const [file, setFile] = useState<File | null>(null)
  const [slug, setSlug] = useState("")
  const [visibility, setVisibility] = useState<Visibility>("private")
  const [answers, setAnswers] = useState<ModeAnswers>(INITIAL_ANSWERS)
  const [checked, setChecked] = useState<ImportOut | null>(null)
  const mutation = useImport()
  const problem = mutation.error ? withoutFields(toProblem(mutation.error), ["slug", "namespace"]) : null
  const changed = () => {
    setChecked(null)
    mutation.reset()
  }
  const request = (dryRun: boolean) => ({
    kind, file: file!, slug, visibility, mode: modeOf(kind, answers), namespace: namespaceOf(kind, answers), dryRun,
  })
  const detected = typeof checked?.report.detected_namespace === "string" ? checked.report.detected_namespace : undefined

  const check = () => mutation.mutate(request(true), {
    onSuccess: (result) => {
      setChecked(result)
      const found = result.report.detected_namespace
      if (modeOf(kind, answers) === "continued" && !answers.namespace && typeof found === "string") {
        setAnswers({ ...answers, namespace: found })
      }
    },
  })
  const run = () => mutation.mutate(request(false), {
    onSuccess: (result) => result.project && onImported(result as Imported),
  })

  return (
    <div className="grid gap-4">
      <FileField kind={kind} onFile={(next) => {
        setFile(next)
        if (next && !slug) setSlug(slugFromFileName(next.name))
        changed()
      }} />
      <SlugField value={slug} error={problem?.fields.slug} onChange={(next) => { setSlug(next); changed() }} />
      <ChoiceGroup legend={t("projects.visibility")} value={visibility} onChange={(next) => { setVisibility(next); changed() }}
        choices={[{ value: "private", label: t("projects.private") }, { value: "public", label: t("projects.public") }]} />
      <ModeQuestions kind={kind} answers={answers} detected={detected} error={problem?.fields.namespace}
        onChange={(next) => { setAnswers(next); changed() }} />
      {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
      {checked && (
        <section className="grid gap-2 rounded-md border p-3" aria-label={t("imports.reportTitle")}>
          <h3 className="text-sm font-medium">{t("imports.reportTitle")}</h3>
          <ImportReport report={checked.report} />
        </section>
      )}
      <div className="flex justify-end gap-2">
        {mutation.isPending && <Spinner />}
        {checked ? (
          <Button type="button" onClick={run} disabled={mutation.isPending}>{t("imports.import")}</Button>
        ) : (
          <Button type="button" onClick={check} disabled={!file || !isValidSlug(slug) || mutation.isPending}>{t("imports.check")}</Button>
        )}
      </div>
    </div>
  )
}
