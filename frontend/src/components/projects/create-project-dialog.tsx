import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { ChoiceGroup } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { KINDS, useCreateProject, type Kind } from "@/hooks/use-projects"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { isValidSlug } from "@/lib/slug"

type Draft = { kind: Kind; slug: string; titleDe: string; titleEn: string; visibility: "private" | "public"; namespace: string }
const FIELDS_AT_INPUTS = ["slug", "title", "namespace"]
const EMPTY: Draft = { kind: "documentation", slug: "", titleDe: "", titleEn: "", visibility: "private", namespace: "" }

function TextField({ id, label, value, error, hint, onChange }: {
  id: string; label: string; value: string; error?: string; hint?: string; onChange: (value: string) => void
}) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} />
      {(error || hint) && <p className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{error ?? hint}</p>}
    </div>
  )
}

function toBody(draft: Draft) {
  const title: Record<string, string> = {}
  if (draft.titleDe.trim()) title.de = draft.titleDe.trim()
  if (draft.titleEn.trim()) title.en = draft.titleEn.trim()
  return { kind: draft.kind, slug: draft.slug, title, visibility: draft.visibility, namespace: draft.namespace.trim() || undefined }
}

/** Create an empty project (mode `new`, ADR-0020) of any kind. */
export function CreateProjectDialog() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const mutation = useCreateProject()
  const problem = mutation.error ? withoutFields(toProblem(mutation.error), FIELDS_AT_INPUTS) : null
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })
  const slugError = problem?.fields.slug ?? (draft.slug && !isValidSlug(draft.slug) ? t("projects.slugInvalid") : undefined)
  const ready = isValidSlug(draft.slug) && Boolean(draft.titleDe.trim() || draft.titleEn.trim())
  const submit = (event: FormEvent) => {
    event.preventDefault()
    mutation.mutate(toBody(draft), {
      onSuccess: (project) => {
        setOpen(false)
        setDraft(EMPTY)
        navigate(`/p/${project.slug}`)
      },
    })
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); mutation.reset() }}>
      <DialogTrigger asChild>
        <Button>{t("projects.create")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("projects.createTitle")}</DialogTitle>
            <DialogDescription>{t("projects.createDescription")}</DialogDescription>
          </DialogHeader>
          <ChoiceGroup legend={t("projects.kind")} value={draft.kind} onChange={(kind) => set({ kind })}
            choices={KINDS.map((kind) => ({ value: kind, label: t(`projects.kinds.${kind}`) }))} />
          <TextField id="create-slug" label={t("projects.slug")} value={draft.slug} error={slugError} hint={t("projects.slugHint")}
            onChange={(slug) => set({ slug })} />
          <TextField id="create-title-de" label={t("projects.titleDe")} value={draft.titleDe} error={problem?.fields.title}
            onChange={(titleDe) => set({ titleDe })} />
          <TextField id="create-title-en" label={t("projects.titleEn")} value={draft.titleEn} onChange={(titleEn) => set({ titleEn })} />
          <ChoiceGroup legend={t("projects.visibility")} value={draft.visibility} onChange={(visibility) => set({ visibility })}
            choices={[{ value: "private", label: t("projects.private") }, { value: "public", label: t("projects.public") }]} />
          <TextField id="create-namespace" label={t("projects.ownNamespace")} value={draft.namespace} error={problem?.fields.namespace}
            hint={t("projects.ownNamespaceHint")} onChange={(namespace) => set({ namespace })} />
          {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
          <DialogFooter>
            <Button type="submit" disabled={!ready || mutation.isPending}>{t("projects.createSubmit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
