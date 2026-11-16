import { useId, useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { CandidateList } from "@/components/profile-editor/candidate-list"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { type Relation, RelationStep } from "@/components/profile-editor/relation-step"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { usePropertyCandidates } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"
import { type AddChoice, fieldKey, ProfileDraft, type ProfileField } from "@/lib/profile-draft"

/**
 * "Add field" of one section (WP-094, Q55 A): the properties of the data model that fit the section's class, in plain words (label,
 * definition; never web addresses). A value property is added at once; a relation asks whether it becomes a section with its own
 * fields or a vocabulary term (D2), and a term field opens its settings so the vocabulary can be chosen.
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
  const id = useId()
  const [inherited, setInherited] = useState(false)
  const [relation, setRelation] = useState<PropertyCandidateOut | null>(null)
  const candidates = usePropertyCandidates(slug, section?.target_class ?? formClass, inherited, true)
  const exists = (c: PropertyCandidateOut, choice: AddChoice) =>
    Boolean(draft.find(fieldKey({ path: ProfileDraft.pathFor(section, c, choice) })))
  const choices = (c: PropertyCandidateOut): Relation[] =>
    (["section", "term"] as const).filter(
      (r) => (r !== "section" || Boolean(ProfileDraft.firstRange(c))) && !exists(c, r)
    )
  const add = (c: PropertyCandidateOut, choice: AddChoice) => {
    const next = draft.addField(section, c, choice, group)
    if (next === draft) return
    change(next)
    onDone()
    if (choice === "term") select(fieldKey({ path: ProfileDraft.pathFor(section, c, choice) }))
  }
  const pick = (c: PropertyCandidateOut) => {
    if (c.kind === "datatype") return add(c, "value")
    setRelation(c)
  }
  if (relation)
    return (
      <RelationStep
        label={pickLang(relation.label, i18n.language)?.text ?? t("designer.unnamed")}
        available={choices(relation)}
        onBack={() => setRelation(null)}
        onAdd={(how) => add(relation, how)}
      />
    )
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.addTitle")}</DialogTitle>
        <DialogDescription>{t("designer.addHint")}</DialogDescription>
      </DialogHeader>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-inherited`}
          checked={inherited}
          onCheckedChange={(checked) => setInherited(checked === true)}
        />
        <Label htmlFor={`${id}-inherited`} className="font-normal">
          {t("designer.moreGeneral")}
        </Label>
      </div>
      {candidates.isLoading && <Spinner aria-label={t("common.loading")} />}
      {candidates.error && <ProblemAlert problem={toProblem(candidates.error)} />}
      {candidates.data && (
        <CandidateList
          candidates={candidates.data}
          isFull={(c) => (c.kind === "datatype" ? exists(c, "value") : !choices(c).length)}
          isUsed={(c) => draft.uses(section, c.uri)}
          onPick={pick}
        />
      )}
    </>
  )
}
