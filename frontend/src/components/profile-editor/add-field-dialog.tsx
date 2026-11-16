import { useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { CandidateList } from "@/components/profile-editor/candidate-list"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { RelationStep } from "@/components/profile-editor/relation-step"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { useFieldCandidates } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"
import { type FieldPick, fieldKey, ProfileDraft, type ProfileField } from "@/lib/profile-draft"

/**
 * "Add field" of one section (WP-094, Q55 A, WP-136): the properties that fit the section's class, grouped by the data model that
 * states them, in plain words. A value property is added at once; a relation asks which value class and how it is filled unless only
 * one way is left, and a term field opens its settings so the vocabulary can be chosen.
 */
export function AddFieldDialog({
  section,
  group,
  sectionName,
}: {
  section: ProfileField | null
  group: string | null
  sectionName: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          aria-label={t("designer.addFieldTo", { section: sectionName })}
        >
          <Plus aria-hidden />
          {t("designer.addField")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && <AddFieldBody section={section} group={group} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function AddFieldBody({
  section,
  group,
  onDone,
}: {
  section: ProfileField | null
  group: string | null
  onDone: () => void
}) {
  const { t, i18n } = useTranslation()
  const { slug, formClass, draft, change, select } = useDesigner()
  const [relation, setRelation] = useState<PropertyCandidateOut | null>(null)
  const candidates = useFieldCandidates(slug, section?.target_class ?? formClass)
  const keyOf = (pick: FieldPick) =>
    fieldKey({ path: ProfileDraft.pathFor(section, pick.property, pick.choice, pick.range) })
  const options = (c: PropertyCandidateOut) =>
    (c.kind === "datatype" ? [ProfileDraft.defaultPick(c)] : ProfileDraft.relationPicks(c)).filter(
      (pick) => !draft.find(keyOf(pick))
    )
  const add = (pick: FieldPick) => {
    const next = draft.addField(section, pick.property, pick.choice, group, pick.range)
    if (next === draft) return
    change(next)
    onDone()
    if (pick.choice === "term") select(keyOf(pick))
  }
  const pick = (c: PropertyCandidateOut) => {
    const open = options(c)
    if (open.length === 1) return add(open[0])
    setRelation(c)
  }
  if (relation)
    return (
      <RelationStep
        label={pickLang(ProfileDraft.labelFor(relation), i18n.language)?.text ?? t("designer.unnamed")}
        options={options(relation)}
        onBack={() => setRelation(null)}
        onAdd={add}
      />
    )
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.addTitle")}</DialogTitle>
        <DialogDescription>{t("designer.addHint")}</DialogDescription>
      </DialogHeader>
      {candidates.isLoading && <Spinner aria-label={t("common.loading")} />}
      {candidates.error && <ProblemAlert problem={toProblem(candidates.error)} />}
      {candidates.groups && (
        <CandidateList
          groups={candidates.groups}
          isFull={(c) => !options(c).length}
          mode={{ kind: "pick", onPick: pick, isUsed: (c) => draft.uses(section, c.uri) }}
        />
      )}
    </>
  )
}
