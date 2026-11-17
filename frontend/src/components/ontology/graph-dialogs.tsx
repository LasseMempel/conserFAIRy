import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Connection } from "@/hooks/use-graph-edit"
import type { GraphEdge } from "@/lib/ontology-graph"
import type { RelationEnd } from "@/lib/ontology-relations"

const OPTION = "h-auto w-full justify-start whitespace-normal text-left"

/** A relation the connection may be added to. */
export type RelationChoice = { id: string; label: string }

/** The menu after dragging class A onto class B (WP-118 D1, WP-132 D3): "A is a kind of B" | "New relation from A to B" | "Add to an
 * existing relation…" (then the user's own relations) | cancel. */
export function ConnectDialog({
  connection,
  relations,
  onKindOf,
  onRelation,
  onExisting,
  onClose,
}: {
  connection: Connection
  relations: RelationChoice[]
  onKindOf: () => void
  onRelation: () => void
  onExisting: (relation: RelationChoice) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [picking, setPicking] = useState(false)
  const names = { source: connection.source.label, target: connection.target.label }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("ontology.graph.connect.title")}</DialogTitle>
          <DialogDescription>
            {picking
              ? t("ontology.graph.connect.existingDescription", names)
              : t("ontology.graph.connect.description", names)}
          </DialogDescription>
        </DialogHeader>
        {picking ? (
          <div className="grid max-h-64 gap-1 overflow-y-auto">
            {relations.map((relation) => (
              <Button
                key={relation.id}
                variant="outline"
                className={OPTION}
                onClick={() => {
                  onExisting(relation)
                  onClose()
                }}
              >
                {relation.label}
              </Button>
            ))}
            {!relations.length && (
              <p className="text-sm text-muted-foreground">{t("ontology.graph.connect.noExisting")}</p>
            )}
          </div>
        ) : (
          <div className="grid gap-1">
            <Button
              variant="outline"
              className={OPTION}
              onClick={() => {
                onKindOf()
                onClose()
              }}
            >
              {t("ontology.graph.connect.kindOf", names)}
            </Button>
            <Button
              variant="outline"
              className={OPTION}
              onClick={() => {
                onRelation()
                onClose()
              }}
            >
              {t("ontology.graph.connect.relation", names)}
            </Button>
            <Button variant="outline" className={OPTION} onClick={() => setPicking(true)}>
              {t("ontology.graph.connect.existing")}
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type EdgeProps = {
  edge: GraphEdge
  source: string
  target: string
  /** Null when the edge belongs to an element that is not the user's to change (read-only, imported, fixed). `end`: the list the
   * user chose when the edge asks for it (`askEnd`, WP-132 D3). */
  onRemove: ((end?: RelationEnd) => void) | null
  onOpen: (localId: string) => void
  onClose: () => void
}

/** What can be done with an edge (WP-118): open the relation's details, or remove the edge after a confirmation (D2: no undo yet);
 * when domain and range both list several classes, the confirmation asks which of the two ends leaves (WP-132 D3). */
export function EdgeDialog({ edge, source, target, onRemove, onOpen, onClose }: EdgeProps) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const title =
    edge.kind === "kindOf"
      ? t("ontology.graph.edge.kindOf", { source, target })
      : t("ontology.graph.edge.relation", { source, target, label: edge.label })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {!confirming
              ? t("ontology.graph.edge.description")
              : edge.askEnd
                ? t("ontology.graph.edge.confirmEnd")
                : t("ontology.graph.edge.confirm")}
          </DialogDescription>
          {confirming && edge.reverse && (
            <p className="text-sm font-medium">{t("ontology.graph.edge.reverseFollows", { reverse: edge.reverse })}</p>
          )}
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          {!confirming && edge.property && (
            <Button
              variant="outline"
              onClick={() => {
                onOpen(edge.property!)
                onClose()
              }}
            >
              {t("ontology.graph.edge.open")}
            </Button>
          )}
          {!confirming && onRemove && (
            <Button variant="outline" onClick={() => setConfirming(true)}>
              {t("ontology.graph.edge.remove")}
            </Button>
          )}
          {confirming && onRemove && !edge.askEnd && (
            <Button
              variant="destructive"
              onClick={() => {
                onRemove()
                onClose()
              }}
            >
              {t("ontology.graph.edge.removeConfirm")}
            </Button>
          )}
          {confirming &&
            onRemove &&
            edge.askEnd &&
            (["domain", "range"] as const).map((end) => (
              <Button
                key={end}
                variant="destructive"
                onClick={() => {
                  onRemove(end)
                  onClose()
                }}
              >
                {t(end === "domain" ? "ontology.graph.edge.removeDomain" : "ontology.graph.edge.removeRange", {
                  source,
                  target,
                })}
              </Button>
            ))}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
