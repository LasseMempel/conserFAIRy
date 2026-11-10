import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectOut } from "@/api/app/types.gen"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ImportFlow } from "@/components/imports/import-flow"
import { SETUP_STEPS, type SetupStep } from "@/components/imports/setup-flow"
import { SetupSteps } from "@/components/imports/setup-steps"
import { LangText } from "@/components/values/lang-text"

type Imported = Record<Exclude<SetupStep, "done">, ProjectOut[]>
const NONE: Imported = { vocabulary: [], ontology: [], profile: [] }

function ImportedList({ projects }: { projects: ProjectOut[] }) {
  if (projects.length === 0) return null
  return (
    <ul className="grid gap-1 text-sm">
      {projects.map((project) => (
        <li key={project.slug}>
          <Link to={`/p/${project.slug}`} className="underline underline-offset-2"><LangText value={project.title} /></Link>
          <span className="ml-2 font-mono text-xs text-muted-foreground">{project.slug}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Three-file setup (domain model § Import and export formats): vocabularies (any number) → ontology → profile. Each step is a
 * normal import, so earlier steps stay imported when a later one fails (one transaction for all is WP-029).
 */
export function SetupWizard() {
  const { t } = useTranslation()
  const [step, setStep] = useState<SetupStep>("vocabulary")
  const [imported, setImported] = useState<Imported>(NONE)
  const next = () => setStep(SETUP_STEPS[SETUP_STEPS.indexOf(step) + 1])
  if (step === "done") {
    const all = [...imported.vocabulary, ...imported.ontology, ...imported.profile]
    return (
      <div className="grid gap-4">
        <SetupSteps current={step} />
        <p className="text-sm">{all.length ? t("setup.finished") : t("setup.nothingImported")}</p>
        <ImportedList projects={all} />
      </div>
    )
  }
  const done = imported[step]
  const canAddMore = step === "vocabulary" || done.length === 0
  return (
    <div className="grid gap-4">
      <SetupSteps current={step} />
      <Alert><AlertDescription>{t("setup.notTransactional")}</AlertDescription></Alert>
      <p className="text-sm text-muted-foreground">{t(`setup.hint.${step}`)}</p>
      <ImportedList projects={done} />
      {canAddMore && (
        <ImportFlow key={`${step}-${done.length}`} kind={step}
          onImported={({ project }) => setImported({ ...imported, [step]: [...done, project] })} />
      )}
      <div className="flex justify-end">
        <Button variant={done.length ? "default" : "outline"} onClick={next}>
          {done.length ? t("setup.next") : t("setup.skip")}
        </Button>
      </div>
    </div>
  )
}
