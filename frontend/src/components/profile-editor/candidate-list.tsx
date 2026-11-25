import { useId, useState } from "react"
import { ChevronRightIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { TechnicalDetails } from "@/components/technical-details"
import { type CandidateGroup, candidateKey } from "@/lib/candidate-groups"
import { pickLang } from "@/lib/lang"
import { ProfileDraft } from "@/lib/profile-draft"

/** Pick one candidate (a button per row) or tick several (a checkbox per row). */
export type CandidateMode =
  | { kind: "pick"; onPick: (c: PropertyCandidateOut) => void; isUsed: (c: PropertyCandidateOut) => boolean }
  | { kind: "tick"; ticked: Set<string>; onToggle: (c: PropertyCandidateOut) => void }

type RowProps = { candidate: PropertyCandidateOut; full: boolean; mode: CandidateMode }

/** The model a row of another data model comes from, on demand only (WP-209). */
function SourceDetails({ candidate: c }: { candidate: PropertyCandidateOut }) {
  const { t, i18n } = useTranslation()
  if (c.source.own) return null
  const title = pickLang(c.source.title, i18n.language)?.text ?? t("designer.unnamed")
  return <TechnicalDetails rows={[{ label: t("designer.sourceModel"), value: `${title} ${c.source.version}` }]} />
}

function CandidateRow({ candidate: c, full, mode }: RowProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const label = pickLang(ProfileDraft.labelFor(c), i18n.language)?.text ?? t("designer.unnamed")
  const definition = pickLang(c.definition, i18n.language)?.text
  const text = (
    <>
      <span className="flex flex-wrap items-center gap-2 font-medium">
        {label}
        {mode.kind === "pick" && mode.isUsed(c) && <Badge variant="secondary">{t("designer.alreadyUsed")}</Badge>}
      </span>
      {definition && <span className="line-clamp-2 text-xs font-normal text-muted-foreground">{definition}</span>}
    </>
  )
  if (mode.kind === "tick")
    return (
      <li className="grid gap-1 rounded-md border p-2">
        <div className="flex items-start gap-2">
          <Checkbox
            id={id}
            className="mt-0.5"
            disabled={full}
            checked={!full && mode.ticked.has(candidateKey(c))}
            onCheckedChange={() => mode.onToggle(c)}
          />
          <label htmlFor={id} className="grid gap-0.5 text-sm">
            {text}
          </label>
        </div>
        <SourceDetails candidate={c} />
      </li>
    )
  return (
    <li className="grid gap-1">
      <button
        type="button"
        disabled={full}
        onClick={() => mode.onPick(c)}
        className="grid w-full gap-0.5 rounded-md border p-2 text-left hover:bg-accent disabled:opacity-60 disabled:hover:bg-transparent"
      >
        {text}
      </button>
      <SourceDetails candidate={c} />
    </li>
  )
}

type GroupProps = {
  group: CandidateGroup
  items: PropertyCandidateOut[]
  searching: boolean
  isFull: (c: PropertyCandidateOut) => boolean
  mode: CandidateMode
}

/**
 * One group: the data model's own fields open, "More properties" (every built-on model, sorted by label, WP-209) and the reverse
 * relations collapsed until opened or searched.
 */
function CandidateGroupSection({ group, items, searching, isFull, mode }: GroupProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const title = pickLang(group.title, i18n.language)?.text
  const heading =
    group.kind === "own"
      ? t("designer.fromDataModel", { title: title ?? t("designer.ownDataModel") })
      : group.kind === "reverse"
        ? t("designer.reverseRelations")
        : t("designer.moreProperties")
  const labelOf = (c: PropertyCandidateOut) => pickLang(ProfileDraft.labelFor(c), i18n.language)?.text ?? ""
  const rows =
    group.kind === "built-on" ? items.toSorted((a, b) => labelOf(a).localeCompare(labelOf(b), i18n.language)) : items
  const list = (
    <ul className="grid gap-1" aria-label={heading}>
      {rows.map((c) => (
        <CandidateRow key={candidateKey(c)} candidate={c} full={isFull(c)} mode={mode} />
      ))}
    </ul>
  )
  if (group.kind === "own")
    return (
      <section className="grid gap-2">
        <h3 className="text-sm font-medium">{heading}</h3>
        {list}
      </section>
    )
  return (
    <Collapsible open={open || searching} onOpenChange={setOpen} className="group/candidates grid gap-2">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="justify-self-start">
          <ChevronRightIcon className="transition-transform group-data-[state=open]/candidates:rotate-90" />
          {heading}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-2">
        <p className="text-xs text-muted-foreground">
          {group.kind === "reverse" ? t("designer.reverseHint") : t("designer.ownFitsBetter")}
        </p>
        {list}
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The properties a field may record in plain words (label, definition; never web addresses), grouped, with a search box. */
export function CandidateList({
  groups,
  isFull,
  mode,
}: {
  groups: CandidateGroup[]
  isFull: (c: PropertyCandidateOut) => boolean
  mode: CandidateMode
}) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState("")
  const lower = (s: string) => s.toLocaleLowerCase(i18n.language)
  const needle = lower(search.trim())
  const matches = (c: PropertyCandidateOut) =>
    !needle ||
    lower(
      `${pickLang(ProfileDraft.labelFor(c), i18n.language)?.text ?? ""} ${pickLang(c.definition, i18n.language)?.text ?? ""}`
    ).includes(needle)
  const shown = groups.map((group) => ({ group, items: group.items.filter(matches) })).filter((g) => g.items.length)
  return (
    <>
      <Input
        type="search"
        aria-label={t("designer.searchFields")}
        placeholder={t("designer.searchFields")}
        value={search}
        maxLength={200}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!shown.length && <p className="text-sm text-muted-foreground">{t("designer.noCandidates")}</p>}
      {shown.map(({ group, items }) => (
        <CandidateGroupSection
          key={group.id}
          group={group}
          items={items}
          searching={Boolean(needle)}
          isFull={isFull}
          mode={mode}
        />
      ))}
    </>
  )
}
