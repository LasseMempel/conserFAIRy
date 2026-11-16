import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { CandidateList } from "@/components/profile-editor/candidate-list"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useFieldCandidates } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"
import { type CandidateGroup, candidateKey, preselected } from "@/lib/candidate-groups"
import { type FieldPick, fieldKey, ProfileDraft } from "@/lib/profile-draft"

/** The ticked candidates of class form `cls` (own fields ticked at first) and the picks they add, in candidate order (WP-136). */
function usePicks(cls: string) {
  const { slug, forms } = useDesigner()
  const candidates = useFieldCandidates(slug, cls)
  const [ticked, setTicked] = useState<Set<string> | null>(null)
  const all: PropertyCandidateOut[] = (candidates.groups ?? []).flatMap((g: CandidateGroup) => g.items)
  const current = ticked ?? new Set(all.filter(preselected).map(candidateKey))
  const draft = forms.draftOf(cls)
  const isFull = (c: PropertyCandidateOut) => {
    const pick = ProfileDraft.defaultPick(c)
    return Boolean(draft.find(fieldKey({ path: ProfileDraft.pathFor(null, c, pick.choice, pick.range) })))
  }
  const onToggle = (c: PropertyCandidateOut) => {
    const next = new Set(current)
    if (!next.delete(candidateKey(c))) next.add(candidateKey(c))
    setTicked(next)
  }
  const picks: FieldPick[] = all.filter((c) => current.has(candidateKey(c)) && !isFull(c)).map(ProfileDraft.defaultPick)
  return { candidates, ticked: current, onToggle, isFull, picks }
}

/**
 * "Pick fields" of a new class form (ADR-0028 § 9): the candidates of its class with the data model's own ones ticked; untick to
 * drop, tick more from the other groups; "Add n fields" adds them (none is fine). A relation becomes a term field when one of its
 * value classes is a term class, else a section; the field cards change that afterwards.
 */
export function PickFields({
  cls,
  onBack,
  onAdd,
}: {
  cls: string
  onBack?: () => void
  onAdd: (picks: FieldPick[]) => void
}) {
  const { t } = useTranslation()
  const { className } = useDesigner()
  const { candidates, ticked, onToggle, isFull, picks } = usePicks(cls)
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.pickTitle", { name: className(cls) })}</DialogTitle>
        <DialogDescription>{t("designer.pickHint")}</DialogDescription>
      </DialogHeader>
      {candidates.isLoading && <Spinner aria-label={t("common.loading")} />}
      {candidates.error && <ProblemAlert problem={toProblem(candidates.error)} />}
      {candidates.groups && (
        <CandidateList groups={candidates.groups} isFull={isFull} mode={{ kind: "tick", ticked, onToggle }} />
      )}
      <DialogFooter>
        {onBack && (
          <Button type="button" variant="outline" onClick={onBack}>
            {t("designer.back")}
          </Button>
        )}
        <Button type="button" disabled={!candidates.groups} onClick={() => onAdd(picks)}>
          {t("designer.addFields", { count: picks.length })}
        </Button>
      </DialogFooter>
    </>
  )
}

/** `PickFields` in its own dialog: for the class form a relation adds on the way (linked list, "add the form part"). */
export function PickFieldsDialog({
  cls,
  open,
  onOpenChange,
  onAdd,
}: {
  cls: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (picks: FieldPick[]) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && (
          <PickFields
            cls={cls}
            onAdd={(picks) => {
              onAdd(picks)
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
