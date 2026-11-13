import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { Connection } from "@/hooks/use-graph-edit"
import type { GraphEdge } from "@/lib/ontology-graph"

const OPTION = "h-auto w-full justify-start whitespace-normal text-left"

/** The menu after dragging class A onto class B (WP-118 D1): "A is a kind of B" | "New relation from A to B" | cancel. */
export function ConnectDialog({ connection, onKindOf, onRelation, onClose }: {
  connection: Connection; onKindOf: () => void; onRelation: () => void; onClose: () => void
}) {
  const { t } = useTranslation()
  const names = { source: connection.source.label, target: connection.target.label }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("ontology.graph.connect.title")}</DialogTitle>
          <DialogDescription>{t("ontology.graph.connect.description", names)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1">
          <Button variant="outline" className={OPTION} onClick={() => { onKindOf(); onClose() }}>{t("ontology.graph.connect.kindOf", names)}</Button>
          <Button variant="outline" className={OPTION} onClick={() => { onRelation(); onClose() }}>{t("ontology.graph.connect.relation", names)}</Button>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type EdgeProps = {
  edge: GraphEdge; source: string; target: string
  /** Null when the edge belongs to an element that is not the user's to change (read-only, imported, fixed). */
  onRemove: (() => void) | null
  onOpen: (localId: string) => void; onClose: () => void
}

/** What can be done with an edge (WP-118): open the relation's details, or remove the edge after a confirmation (D2: no undo yet). */
export function EdgeDialog({ edge, source, target, onRemove, onOpen, onClose }: EdgeProps) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const title = edge.kind === "kindOf"
    ? t("ontology.graph.edge.kindOf", { source, target })
    : t("ontology.graph.edge.relation", { source, target, label: edge.label })
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{confirming ? t("ontology.graph.edge.confirm") : t("ontology.graph.edge.description")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          {!confirming && edge.property && (
            <Button variant="outline" onClick={() => { onOpen(edge.property!); onClose() }}>{t("ontology.graph.edge.open")}</Button>
          )}
          {!confirming && onRemove && <Button variant="outline" onClick={() => setConfirming(true)}>{t("ontology.graph.edge.remove")}</Button>}
          {confirming && onRemove && (
            <Button variant="destructive" onClick={() => { onRemove(); onClose() }}>{t("ontology.graph.edge.removeConfirm")}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
