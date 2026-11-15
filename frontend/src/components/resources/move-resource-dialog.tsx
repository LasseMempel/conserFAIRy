import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { useMoveResource } from "@/hooks/use-resources"
import { useMovedText } from "@/hooks/use-tree-move"
import { descendantsOf, labelOf, searchTree, type Tree } from "@/lib/tree"

type Props = { slug: string; resource: ResourceOut; tree: Tree; onClose: () => void; onMoved: (notice: string) => void }

/**
 * "Move to…": the keyboard and touch path of a tree move. Search the new parent or choose the top level; the entry then sits under
 * that one only (D2). The entry itself and everything below it are not offered.
 */
export function MoveResourceDialog({ slug, resource, tree, onClose, onMoved }: Props) {
  const { t } = useTranslation()
  const localId = resource.local_id ?? ""
  const [query, setQuery] = useState("")
  const [target, setTarget] = useState<string | null | undefined>(undefined)
  const mutation = useMoveResource(slug)
  const movedText = useMovedText(tree)
  const hits = searchTree(tree, query, new Set([localId, ...descendantsOf(tree, localId)]))
  const submit = () => {
    if (target === undefined) return
    mutation.mutateAsync({ localId, from: null, to: target, replace: true }).then(
      () => {
        onMoved(movedText(localId, target))
        onClose()
      },
      () => {}
    )
  }
  const option = (id: string | null, label: string) => (
    <li key={id ?? ""}>
      <Button
        type="button"
        size="sm"
        variant={target === id ? "secondary" : "ghost"}
        aria-pressed={target === id}
        className="h-auto w-full justify-start text-left whitespace-normal"
        onClick={() => setTarget(id)}
      >
        {label}
      </Button>
    </li>
  )
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("resources.move.title")}</DialogTitle>
          <DialogDescription>{t("resources.move.description", { label: labelOf(tree, localId) })}</DialogDescription>
        </DialogHeader>
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("resources.form.search")}
          aria-label={t("resources.move.search")}
        />
        <ul className="grid gap-0.5">
          {option(null, t("resources.move.topLevel"))}
          {hits.map((id) => option(id, labelOf(tree, id)))}
        </ul>
        {query.trim() && hits.length === 0 && (
          <p className="text-xs text-muted-foreground">{t("resources.form.noMatches")}</p>
        )}
        <MoveFeedback mutation={mutation} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button disabled={target === undefined || mutation.isPending} onClick={submit}>
            {t("resources.move.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
