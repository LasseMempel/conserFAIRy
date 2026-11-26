import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ImportOut } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { Advanced, TechnicalDetails } from "@/components/technical-details"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { ImportReport, ImportSummary } from "@/components/imports/import-report"
import { BelongsToField } from "@/components/projects/belongs-to-field"
import { addressesOf, asksCodes, codesOf, INITIAL_ANSWERS, modeOf, namespaceOf } from "@/components/imports/import-mode"
import type { ModeAnswers } from "@/components/imports/import-mode"
import { CodesNote, ImportedWithAddresses, MovedNote } from "@/components/imports/new-addresses"
import { movesOf } from "@/components/imports/report-keys"
import { ModeQuestions } from "@/components/imports/mode-questions"
import { useImport, type ImportKind } from "@/hooks/use-import"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { UPLOAD_MAX_BYTES, UPLOAD_MAX_MB } from "@/lib/limits"
import { isValidSlug, slugFromFileName } from "@/lib/slug"

type Visibility = "private" | "public"
/** File endings the chooser offers per kind (W-4); the server accepts the same formats and says so for any other file. */
const ACCEPT: Record<ImportKind, string> = {
  vocabulary: ".ttl,.jsonld,.rdf,.xml,.owl",
  ontology: ".ttl,.jsonld,.rdf,.xml,.owl",
  profile: ".ttl,.jsonld,.rdf,.xml",
}
type Imported = ImportOut & { project: NonNullable<ImportOut["project"]> }

/** The file chooser; a file above the server's upload limit is refused here, before any upload, with the server's sentence. */
export function FileField({ kind, onFile }: { kind: ImportKind; onFile: (file: File | null) => void }) {
  const { t } = useTranslation()
  const [tooLarge, setTooLarge] = useState(false)
  const choose = (file: File | null) => {
    const refused = file !== null && file.size > UPLOAD_MAX_BYTES
    setTooLarge(refused)
    onFile(refused ? null : file)
  }
  return (
    <div className="grid gap-1">
      <Label htmlFor={`import-file-${kind}`}>{t("imports.file")}</Label>
      <Input
        id={`import-file-${kind}`}
        type="file"
        accept={ACCEPT[kind]}
        aria-invalid={tooLarge}
        onChange={(e) => choose(e.target.files?.[0] ?? null)}
      />
      {tooLarge && (
        <p className="text-xs text-destructive">{t("errors.import.too_large", { max_mb: UPLOAD_MAX_MB })}</p>
      )}
      <p className="text-xs text-muted-foreground">{t(`imports.fileHint.${kind}`)}</p>
      {kind === "vocabulary" && <p className="text-xs text-muted-foreground">{t("imports.termList")}</p>}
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
      <Input
        id="import-slug"
        value={value}
        aria-invalid={Boolean(message)}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className={message ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {message ?? t("projects.slugHint")}
      </p>
    </div>
  )
}

function VisibilityField({ value, onChange }: { value: Visibility; onChange: (value: Visibility) => void }) {
  const { t } = useTranslation()
  return (
    <ChoiceGroup
      legend={t("create.visibility")}
      value={value}
      onChange={onChange}
      choices={[
        { value: "private", label: t("projects.private") },
        { value: "public", label: t("projects.public") },
      ]}
    />
  )
}

/** The plain summary of a check; the full report is in the technical details. */
function CheckResult({ checked, recommendCodes }: { checked: ImportOut; recommendCodes: boolean }) {
  const { t } = useTranslation()
  return (
    <section className="grid gap-2" aria-label={t("imports.reportTitle")}>
      <ImportSummary report={checked.report} />
      <MovedNote report={checked.report} />
      <CodesNote report={checked.report} recommend={recommendCodes} />
      <TechnicalDetails label={t("imports.fullReport")}>
        <ImportReport report={checked.report} />
      </TechnicalDetails>
    </section>
  )
}

/**
 * One import of a vocabulary, ontology or profile file: choose the file and answer "change it here?" (ADR-0020, recommended answer
 * preselected); short name, visibility and namespace under "Advanced". Check the file (dry run, nothing is stored), read the plain
 * summary (full report in the technical details) and import. Any change requires a new check.
 */
function ImportForm({ kind, onImported }: { kind: ImportKind; onImported: (result: Imported) => void }) {
  const { t } = useTranslation()
  const [file, setFile] = useState<File | null>(null)
  const [slug, setSlug] = useState("")
  const [visibility, setVisibility] = useState<Visibility>("private")
  const [organisation, setOrganisation] = useState("")
  const [answers, setAnswers] = useState<ModeAnswers>(INITIAL_ANSWERS)
  const [checked, setChecked] = useState<ImportOut | null>(null)
  const [advanced, setAdvanced] = useState(false)
  const mutation = useImport()
  const problem = mutation.error ? withoutFields(toProblem(mutation.error), ["slug", "namespace"]) : null
  const changed = () => {
    setChecked(null)
    mutation.reset()
  }
  const request = (dryRun: boolean) => ({
    kind,
    file: file!,
    slug,
    organisation,
    visibility,
    mode: modeOf(kind, answers),
    namespace: namespaceOf(kind, answers),
    addresses: addressesOf(kind, answers),
    codes: codesOf(kind, answers),
    dryRun,
  })
  const detected =
    typeof checked?.report.detected_namespace === "string" ? checked.report.detected_namespace : undefined

  const check = () =>
    mutation.mutate(request(true), {
      onSuccess: (result) => {
        setChecked(result)
        const found = result.report.detected_namespace
        if (modeOf(kind, answers) === "continued" && !answers.namespace && typeof found === "string") {
          setAnswers({ ...answers, namespace: found })
        }
      },
    })
  const run = () =>
    mutation.mutate(request(false), {
      onSuccess: (result) => result.project && onImported(result as Imported),
    })

  return (
    <div className="grid gap-4">
      <FileField
        kind={kind}
        onFile={(next) => {
          setFile(next)
          if (next && !slug) setSlug(slugFromFileName(next.name))
          changed()
        }}
      />
      <BelongsToField
        id={`import-organisation-${kind}`}
        value={organisation}
        onChange={(next) => {
          setOrganisation(next)
          changed()
        }}
      />
      <ModeQuestions
        kind={kind}
        answers={answers}
        detected={detected}
        error={problem?.fields.namespace}
        onChange={(next) => {
          setAnswers(next)
          changed()
        }}
        advanced={(questions) => (
          <Advanced
            open={
              advanced ||
              Boolean(problem?.fields.slug || problem?.fields.namespace) ||
              (slug !== "" && !isValidSlug(slug))
            }
            onOpenChange={setAdvanced}
          >
            <SlugField
              value={slug}
              error={problem?.fields.slug}
              onChange={(next) => {
                setSlug(next)
                changed()
              }}
            />
            <VisibilityField
              value={visibility}
              onChange={(next) => {
                setVisibility(next)
                changed()
              }}
            />
            {questions}
          </Advanced>
        )}
      />
      {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
      {checked && <CheckResult checked={checked} recommendCodes={asksCodes(kind, answers) && answers.fileCodes} />}
      <div className="flex justify-end gap-2">
        {mutation.isPending && <Spinner />}
        {checked ? (
          <Button type="button" onClick={run} disabled={mutation.isPending}>
            {t("imports.import")}
          </Button>
        ) : (
          <Button type="button" onClick={check} disabled={!file || !isValidSlug(slug) || mutation.isPending}>
            {t("imports.check")}
          </Button>
        )}
      </div>
    </div>
  )
}

/** The import form; an import that gave entries new addresses shows them (old → new, WP-222) before `onImported`. */
export function ImportFlow({ kind, onImported }: { kind: ImportKind; onImported: (result: Imported) => void }) {
  const [imported, setImported] = useState<Imported | null>(null)
  if (imported) return <ImportedWithAddresses result={imported} onContinue={() => onImported(imported)} />
  return (
    <ImportForm
      kind={kind}
      onImported={(result) => (movesOf(result.report).length > 0 ? setImported(result) : onImported(result))}
    />
  )
}
