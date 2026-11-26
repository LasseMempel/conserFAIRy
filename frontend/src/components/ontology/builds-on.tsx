import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import type { ImportedRelease } from "@/api/app/types.gen"
import { TakeDialog } from "@/components/ontology/take-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { ReleasePicker } from "@/components/projects/release-picker"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useReleaseChoice } from "@/hooks/use-release-choice"
import { mayBuildOn, useAddImport, type BuiltOn, type ElementKind, type ReusingProject } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"
import { canEdit } from "@/lib/roles"

/** "Add another data model": one more release to build on (not this project, not one it already builds on). */
function AddImportDialog({ project, onClose }: { project: ReusingProject; onClose: () => void }) {
  const { t } = useTranslation()
  const choice = useReleaseChoice(null, [project.slug, ...(project.imports ?? []).map((i) => i.project)])
  const add = useAddImport(project.slug)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (choice.value) add.mutate(choice.value, { onSuccess: onClose })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("buildsOn.addTitle")}</DialogTitle>
            <DialogDescription>{t("buildsOn.addDescription")}</DialogDescription>
          </DialogHeader>
          <ReleasePicker
            choice={choice}
            id="builds-on-add"
            label={t("buildsOn.model")}
            empty={t("buildsOn.noModels")}
            onPick={() => add.reset()}
          />
          {add.error && <ProblemAlert problem={toProblem(add.error)} />}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={!choice.value || add.isPending}>
              {t("buildsOn.addSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * "Builds on CRM 7.1.3" (D1) above the classes and properties of a data model created to build on others; editors take classes or
 * properties from each release ("Take from …") and add further data models to build on.
 */
export function BuildsOn({
  project,
  kind,
  builtOn,
  taken,
}: {
  project: ReusingProject
  kind: ElementKind
  builtOn: BuiltOn
  taken: (uri: string) => boolean
}) {
  const { t, i18n } = useTranslation()
  const [taking, setTaking] = useState<ImportedRelease | null>(null)
  const [adding, setAdding] = useState(false)
  if (!mayBuildOn(project)) return null
  const editor = canEdit(project)
  const imports = project.imports ?? []
  const titleOf = (from: ImportedRelease) => pickLang(from.title, i18n.language)?.text ?? from.project
  return (
    <section className="grid gap-2 rounded-md border p-3 text-sm" aria-label={t("buildsOn.heading")}>
      <h2 className="font-medium">{t("buildsOn.heading")}</h2>
      {!imports.length && <p className="text-muted-foreground">{t("buildsOn.none")}</p>}
      <ul className="grid gap-1">
        {imports.map((from) => (
          <li key={from.project} className="flex flex-wrap items-center justify-between gap-2">
            <span>{t("buildsOn.release", { title: titleOf(from), version: from.version })}</span>
            {editor && (
              <Button size="sm" variant="outline" onClick={() => setTaking(from)}>
                {t("buildsOn.take", { title: titleOf(from) })}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {editor && (
        <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => setAdding(true)}>
          {imports.length ? t("buildsOn.add") : t("buildsOn.addFirst")}
        </Button>
      )}
      {taking && (
        <TakeDialog
          slug={project.slug}
          from={taking}
          kind={kind}
          builtOn={builtOn}
          taken={taken}
          onClose={() => setTaking(null)}
        />
      )}
      {adding && <AddImportDialog project={project} onClose={() => setAdding(false)} />}
    </section>
  )
}
