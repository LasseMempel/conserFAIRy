import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ProjectOwners } from "@/components/projects/project-owners"
import { useModelName, type BasedOnDialogState } from "@/hooks/use-based-on-dialog"
import type { BasedOnModel } from "@/lib/based-on"
import { pickLang } from "@/lib/lang"
import { labelOf } from "@/lib/tree"

const GROUPS = [
  { name: "own", has: (m: BasedOnModel) => !m.release },
  { name: "builtOn", has: (m: BasedOnModel) => m.builtOn },
  { name: "other", has: (m: BasedOnModel) => Boolean(m.release) && !m.builtOn },
] as const

/** The model whose tree is shown: this data model, those it builds on, then the other readable ones. */
export function ModelSelect({ state, id }: { state: BasedOnDialogState; id: string }) {
  const { t } = useTranslation()
  const name = useModelName()
  const models = state.models.map((m) => m.model)
  const current = state.current?.model
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{t("basedOn.model")}</Label>
      <Select value={state.current?.model.key} onValueChange={state.chooseModel}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {GROUPS.map(({ name: group, has }) => {
            const listed = models.filter(has)
            if (!listed.length) return null
            return (
              <SelectGroup key={group}>
                <SelectLabel>{t(`basedOn.groups.${group}`)}</SelectLabel>
                {listed.map((model) => (
                  <SelectItem key={model.key} value={model.key}>
                    {name(model)}
                  </SelectItem>
                ))}
              </SelectGroup>
            )
          })}
        </SelectContent>
      </Select>
      {current && !current.organisation && <ProjectOwners owners={current.owners} links />}
    </div>
  )
}

/** Hits of the search across all models, each named with its model; choosing one shows it in its model's tree. */
export function SearchHits({ state }: { state: BasedOnDialogState }) {
  const { t } = useTranslation()
  const name = useModelName()
  const tree = (key: string) => state.models.find((m) => m.model.key === key)!.tree
  if (!state.hits.length) return <p className="text-sm text-muted-foreground">{t("buildsOn.noMatches")}</p>
  return (
    <ul className="grid max-h-80 gap-0.5 overflow-y-auto" aria-label={t("basedOn.hits")}>
      {state.hits.map((hit) => (
        <li key={`${hit.model.key} ${hit.id}`}>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-auto w-full justify-start text-left whitespace-normal"
            onClick={() => state.open(hit)}
          >
            {labelOf(tree(hit.model.key), hit.id)}{" "}
            <span className="text-xs text-muted-foreground">{t("basedOn.in", { model: name(hit.model) })}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

/** "a kind of <parent> (<model>)" after a top-level entry whose parent lies in another model (D3). */
export function OutsideNote({ state, id }: { state: BasedOnDialogState; id: string }) {
  const { t } = useTranslation()
  const name = useModelName()
  const parents = state.outside(id)
  if (!parents.length) return null
  return (
    <span className="text-xs text-muted-foreground">
      {parents.map((p) => t("basedOn.kindOf", { parent: p.label, model: name(p.model) })).join("; ")}
    </span>
  )
}

/** The entry chosen in the tree with its definition, and "Pick", or the confirmation that adds its model first (task 4). */
export function ChosenEntry({ state }: { state: BasedOnDialogState }) {
  const { t, i18n } = useTranslation()
  const name = useModelName()
  const { current, selected } = state
  if (!current || !selected) return null
  const definition = pickLang(current.entries.get(selected)?.definition, i18n.language)?.text
  return (
    <div className="grid gap-2 rounded-md border p-2">
      <p className="font-medium">{labelOf(current.tree, selected)}</p>
      {definition && <p className="line-clamp-3 text-xs text-muted-foreground">{definition}</p>}
      {state.confirming && <p className="text-sm">{t("basedOn.confirm", { model: name(current.model) })}</p>}
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={!state.canPick} onClick={state.pick}>
          {state.confirming ? t("basedOn.confirmSubmit") : t("basedOn.pick")}
        </Button>
        {state.confirming && (
          <Button type="button" size="sm" variant="ghost" onClick={state.cancelConfirm}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
    </div>
  )
}
