import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useBasedOnModels, useBasedOnPick } from "@/hooks/use-based-on"
import { useOwnerSummary } from "@/hooks/use-owner-summary"
import type { BuiltOn, ElementKind, ReusingProject } from "@/hooks/use-reuse"
import { outsideParents, searchModels, type BasedOnHit, type BasedOnModel, type LoadedModel } from "@/lib/based-on"
import { pickLang } from "@/lib/lang"
import type { Ref } from "@/lib/resource-form"
import type { Tree } from "@/lib/tree"

type Options = {
  project: ReusingProject
  kind: ElementKind
  builtOn?: BuiltOn
  /** The project's entries (own and taken), to know what is taken already. */
  tree?: Tree
  /** The entry being edited, which cannot be its own parent. */
  self: string | null
  chosen: Ref[]
  onPick: (ref: Ref) => void
}

/** Which model is shown (a built-on one first, else this data model), the entry chosen in its tree, and the search hit whose path
 * the tree opens (`revealed`, D3). */
function useModelFocus(models: LoadedModel[]) {
  const [modelKey, setModelKey] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ key: string; id: string } | null>(null)
  const [revealed, setRevealed] = useState<string | null>(null)
  const current =
    models.find((m) => m.model.key === modelKey) ?? models.find((m) => m.model.builtOn) ?? models[0] ?? null
  const show = (key: string, id: string | null, reveal: boolean) => {
    setModelKey(key)
    setFocus(id ? { key, id } : null)
    if (reveal || !id) setRevealed(id)
  }
  return {
    current,
    selected: focus && current && focus.key === current.model.key ? focus.id : null,
    revealed,
    open: (hit: BasedOnHit) => show(hit.model.key, hit.id, true),
    chooseModel: (key: string) => show(key, null, false),
    select: (id: string) => current && show(current.model.key, id, false),
  }
}

/** The state of the "Based on" dialog (WP-159 D1, D3): the shown model and entry, the search across all models, and the
 * confirmation before a model not built on yet is added (task 4). */
export function useBasedOnDialog({ project, kind, builtOn, tree, self, chosen, onPick }: Options) {
  const { i18n } = useTranslation()
  const lang = i18n.language.split("-")[0]
  const loaded = useBasedOnModels(project, kind, builtOn, lang)
  const focus = useModelFocus(loaded.models)
  const [query, setQuery] = useState("")
  const [confirming, setConfirming] = useState(false)
  const picker = useBasedOnPick(project.slug, (uri) => tree?.nodes.has(uri) ?? false)
  const { current, selected } = focus
  const taken = new Set(chosen.map((ref) => ref.ref ?? ref.uri))
  const pick = async () => {
    if (!current || !selected) return
    if (current.model.release && !current.model.builtOn && !confirming) return setConfirming(true)
    const ref = await picker.pick(current.model, selected)
    setConfirming(false)
    if (ref) onPick(ref)
  }
  const unconfirm =
    <A extends unknown[]>(then: (...args: A) => unknown) =>
    (...args: A) => {
      setConfirming(false)
      then(...args)
    }
  return {
    ...loaded,
    ...focus,
    query,
    setQuery,
    hits: searchModels(loaded.models, query, lang),
    open: unconfirm((hit: BasedOnHit) => {
      focus.open(hit)
      setQuery("")
    }),
    chooseModel: unconfirm(focus.chooseModel),
    select: unconfirm(focus.select),
    outside: (id: string) => (current ? outsideParents(loaded.models, current, id) : []),
    canPick: Boolean(selected && selected !== self && !taken.has(selected)) && !picker.pending,
    confirming,
    cancelConfirm: () => setConfirming(false),
    pick,
    error: loaded.error ?? picker.error,
  }
}

export type BasedOnDialogState = ReturnType<typeof useBasedOnDialog>

/** A model as the dialog names it: title and version, and the organisation or the owners it belongs to (WP-211), so two copies
 * of one model differ. */
export function useModelName(): (model: BasedOnModel) => string {
  const { t, i18n } = useTranslation()
  const ownerSummary = useOwnerSummary()
  return (model) => {
    const title = pickLang(model.title, i18n.language)?.text ?? model.release?.project ?? ""
    const name = model.release ? t("basedOn.modelName", { title, version: model.release.version }) : title
    const belongsTo = pickLang(model.organisation, i18n.language)?.text ?? ownerSummary(model.owners)
    return belongsTo ? `${name} · ${belongsTo}` : name
  }
}
