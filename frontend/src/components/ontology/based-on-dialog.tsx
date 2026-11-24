import { useId } from "react"
import { useTranslation } from "react-i18next"
import { ChosenEntry, ModelSelect, OutsideNote, SearchHits } from "@/components/ontology/based-on-parts"
import { ProblemAlert } from "@/components/problem-alert"
import { ResourceTree } from "@/components/resources/resource-tree"
import { useEditor } from "@/components/resources/edit/use-editor"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useBasedOnDialog, useModelName } from "@/hooks/use-based-on-dialog"
import type { ElementKind, ReusingProject } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"
import type { Ref } from "@/lib/resource-form"

type Props = {
  kind: ElementKind
  project: ReusingProject
  chosen: Ref[]
  onPick: (ref: Ref) => void
  onClose: () => void
}

/** "Based on" (WP-159): choose a data model and browse its classes (or properties) as a tree, or search all models at once, then pick
 * a parent. The tree is the resource tree, read-only (no moves); a top-level entry notes where its parent lies (D3). */
export function BasedOnDialog({ kind, project, chosen, onPick, onClose }: Props) {
  const { t } = useTranslation()
  const id = useId()
  const { builtOn, context } = useEditor()
  const state = useBasedOnDialog({ project, kind, builtOn, tree: context.tree, self: context.self, chosen, onPick })
  const modelName = useModelName()
  const { current } = state
  const searching = Boolean(state.query.trim())
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(`basedOn.title.${kind}`)}</DialogTitle>
          <DialogDescription>{t(`basedOn.description.${kind}`)}</DialogDescription>
        </DialogHeader>
        <Input
          type="search"
          aria-label={t("basedOn.search")}
          placeholder={t("basedOn.search")}
          value={state.query}
          maxLength={200}
          onChange={(e) => state.setQuery(e.target.value)}
        />
        {state.loading && <Spinner aria-label={t("common.loading")} />}
        {state.error !== null && <ProblemAlert problem={toProblem(state.error)} />}
        {searching && <SearchHits state={state} />}
        {!searching && current && (
          <>
            <ModelSelect state={state} id={`${id}-model`} />
            <ResourceTree
              key={`${current.model.key} ${state.revealed ?? ""}`}
              tree={current.tree}
              selected={state.selected}
              onSelect={state.select}
              label={t(`basedOn.tree.${kind}`, { model: modelName(current.model) })}
              note={(entry) => <OutsideNote state={state} id={entry} />}
              reveal={state.revealed}
            />
            <ChosenEntry state={state} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
