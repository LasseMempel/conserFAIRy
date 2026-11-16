import { useId, useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { ChoiceGroup } from "@/components/choice-group"
import { useDesigner } from "@/components/profile-editor/designer-context"
import { ProblemAlert } from "@/components/problem-alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { usePropertyCandidates } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"
import { type AddChoice, fieldKey, ProfileDraft, type ProfileField } from "@/lib/profile-draft"

type Relation = "section" | "term"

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

/** A relation's second step: fill it as a section with its own fields or as a vocabulary term (D2). */
function RelationStep({
  label,
  available,
  onBack,
  onAdd,
}: {
  label: string
  available: Relation[]
  onBack: () => void
  onAdd: (how: Relation) => void
}) {
  const { t } = useTranslation()
  const [how, setHow] = useState<Relation>(available[0])
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.addTitle")}</DialogTitle>
        <DialogDescription>{label}</DialogDescription>
      </DialogHeader>
      <ChoiceGroup
        legend={t("designer.howToFill", { label })}
        value={how}
        onChange={setHow}
        choices={available.map((r) => ({
          value: r,
          label: t(r === "section" ? "designer.asSection" : "designer.asTerm"),
          description: t(r === "section" ? "designer.asSectionHelp" : "designer.asTermHelp"),
        }))}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          {t("designer.back")}
        </Button>
        <Button type="button" onClick={() => onAdd(how)}>
          {t("designer.add")}
        </Button>
      </DialogFooter>
    </>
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
  const [search, setSearch] = useState("")
  const [relation, setRelation] = useState<PropertyCandidateOut | null>(null)
  const candidates = usePropertyCandidates(slug, section?.target_class ?? formClass, inherited, true)
  const text = (map: Record<string, string> | undefined) => pickLang(map, i18n.language)?.text
  const labelOf = (c: PropertyCandidateOut) => text(c.label) ?? t("designer.unnamed")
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
        label={labelOf(relation)}
        available={choices(relation)}
        onBack={() => setRelation(null)}
        onAdd={(how) => add(relation, how)}
      />
    )
  const needle = search.trim().toLocaleLowerCase(i18n.language)
  const visible = (candidates.data ?? []).filter(
    (c) => !needle || `${labelOf(c)} ${text(c.definition) ?? ""}`.toLocaleLowerCase(i18n.language).includes(needle)
  )
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("designer.addTitle")}</DialogTitle>
        <DialogDescription>{t("designer.addHint")}</DialogDescription>
      </DialogHeader>
      <Input
        type="search"
        aria-label={t("designer.searchFields")}
        placeholder={t("designer.searchFields")}
        value={search}
        maxLength={200}
        onChange={(e) => setSearch(e.target.value)}
      />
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
      {candidates.data && !visible.length && (
        <p className="text-sm text-muted-foreground">{t("designer.noCandidates")}</p>
      )}
      <ul className="grid gap-1" aria-label={t("designer.addTitle")}>
        {visible.map((c) => {
          const full = c.kind === "datatype" ? exists(c, "value") : !choices(c).length
          return (
            <li key={c.uri}>
              <button
                type="button"
                disabled={full}
                onClick={() => pick(c)}
                className="grid w-full gap-0.5 rounded-md border p-2 text-left hover:bg-accent disabled:opacity-60 disabled:hover:bg-transparent"
              >
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {labelOf(c)}
                  {draft.uses(section, c.uri) && <Badge variant="secondary">{t("designer.alreadyUsed")}</Badge>}
                </span>
                {text(c.definition) && (
                  <span className="line-clamp-2 text-xs text-muted-foreground">{text(c.definition)}</span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
