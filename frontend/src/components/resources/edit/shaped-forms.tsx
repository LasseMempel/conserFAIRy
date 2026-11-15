import { useId, useState } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut } from "@/api/app/types.gen"
import { ValueTypeChoice, type ValueChoice } from "@/components/ontology/value-type-choice"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { EntryForm, type Attempt, type Target } from "@/components/resources/edit/entry-form"
import type { FieldContext } from "@/components/resources/edit/field-input"
import type { TermClasses } from "@/hooks/use-term-classes"
import type { Ref } from "@/lib/resource-form"
import {
  isMarkedTermClass,
  isPlainValue,
  refIds,
  storedValue,
  TERM_ROOTS,
  valueTypeOf,
  withTermMark,
} from "@/lib/value-types"

type Props = {
  slug: string
  target: Target
  properties: PropertyOut[]
  context: FieldContext
  terms: TermClasses
  onDone: (localId: string | null) => void
  onDirtyChange?: (dirty: boolean) => void
  /** A released property refused a new kind (409 `resource.type_released`): start a new property from what was entered (D4). */
  onReplace?: (attempt: Attempt) => void
}

type Entry = { type: string; data: Record<string, unknown> }

function entryOf(target: Target): Entry {
  return "resource" in target ? target.resource : { type: target.type, data: target.values ?? {} }
}

/** The stored property's reverse name, stated here or on the other property (WP-133). */
function reverseOf(target: Target): Ref | null {
  return "resource" in target
    ? ((target.resource.data.inverseOf as Ref | undefined) ??
        (target.resource.inverse as Ref | null | undefined) ??
        null)
    : null
}

function versionOf(target: Target): string | null {
  return "resource" in target ? target.resource.updated_at : null
}

/** A stored term root ("any term") is kept on save, so an imported `skos:Concept` range does not turn into `crm:E55_Type`. */
function rootIn(value: unknown): string | undefined {
  return refIds(value).find((id) => TERM_ROOTS.includes(id))
}

function choiceOf(entry: Entry, terms: TermClasses, fresh: boolean): ValueChoice {
  if (fresh && refIds(entry.data.range).length === 0) return { id: "text", classes: [] }
  const id = valueTypeOf(entry, terms.terms)
  return { id, classes: id === "term" || id === "thing" ? (entry.data.range as Ref[]) : [] }
}

function withoutKey(data: Record<string, unknown>, key: string, value: unknown[]): Record<string, unknown> {
  const { [key]: _dropped, ...rest } = data
  void _dropped
  return value.length ? { ...rest, [key]: value } : rest
}

/** A property: "What is entered here?" replaces the raw type switch and the range input (WP-124); the rest is the registry form. */
export function PropertyForm({ slug, target, properties, context, terms, onDone, onDirtyChange, onReplace }: Props) {
  const { t } = useTranslation()
  const entry = entryOf(target)
  const fresh = !("resource" in target)
  const [initial, setInitial] = useState(() => choiceOf(entry, terms, fresh))
  const [choice, setChoice] = useState(initial)
  const changed = !fresh && JSON.stringify(choice) !== JSON.stringify(initial)
  const [seen, setSeen] = useState(versionOf(target))
  if (versionOf(target) !== seen) {
    setSeen(versionOf(target))
    if (!changed) {
      setInitial(choiceOf(entry, terms, fresh))
      setChoice(choiceOf(entry, terms, fresh))
    }
  }
  const prepare = (data: Record<string, unknown>): Attempt => {
    const stored = storedValue(
      choice.id,
      choice.classes.filter((ref) => !TERM_ROOTS.includes(refIds([ref])[0]))
    )
    if (!stored) return { type: entry.type, data }
    const range =
      choice.id === "term" && stored.range.length === 0
        ? [{ uri: rootIn(entry.data.range) ?? terms.root }]
        : stored.range
    return { type: stored.type, data: withoutKey(data, "range", range) }
  }
  const header = (
    <ValueTypeChoice
      slug={slug}
      value={choice}
      onChange={setChoice}
      terms={terms}
      context={context}
      reverse={reverseOf(target)}
    />
  )
  const notice = (error: unknown, attempt: Attempt | null) => {
    const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined
    if (code !== "resource.type_released" || !attempt || !onReplace) return null
    return (
      <Button type="button" variant="outline" className="justify-self-start" onClick={() => onReplace(attempt)}>
        {t("valueTypes.replace")}
      </Button>
    )
  }
  const reload = (stored: { data: Record<string, unknown> }) => {
    const next = choiceOf({ type: entry.type, data: stored.data }, terms, false)
    setInitial(next)
    setChoice(next)
  }
  return (
    <EntryForm
      slug={slug}
      target={target}
      properties={properties.filter((p) => p.name !== "range" && !(p.name === "inverseOf" && isPlainValue(choice.id)))}
      context={context}
      shape={{ header, changed, prepare, notice, onReload: reload }}
      onDone={onDone}
      onDirtyChange={onDirtyChange}
    />
  )
}

/** A class: "Its entries are terms from a vocabulary" sets or removes the term root among its superclasses (ADR-0029 § 4). */
export function ClassForm({
  slug,
  target,
  properties,
  context,
  terms,
  onDone,
  onDirtyChange,
}: Omit<Props, "onReplace">) {
  const { t } = useTranslation()
  const id = useId()
  const entry = entryOf(target)
  const [initial, setInitial] = useState(() => isMarkedTermClass(entry.data))
  const [marked, setMarked] = useState(initial)
  const changed = "resource" in target && marked !== initial
  const [seen, setSeen] = useState(versionOf(target))
  if (versionOf(target) !== seen) {
    setSeen(versionOf(target))
    if (!changed) {
      setInitial(isMarkedTermClass(entry.data))
      setMarked(isMarkedTermClass(entry.data))
    }
  }
  const kept = rootIn(entry.data.subClassOf)
  const shown = (data: Record<string, unknown>) =>
    "subClassOf" in data ? withoutKey(data, "subClassOf", withTermMark(data.subClassOf, false, "")) : data
  const prepare = (data: Record<string, unknown>): Attempt => ({
    type: entry.type,
    data: withoutKey(data, "subClassOf", withTermMark(data.subClassOf, marked, kept ?? terms.root)),
  })
  const header = (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={marked} onCheckedChange={(next) => setMarked(next === true)} />
      <Label htmlFor={id} className="font-normal">
        {t("valueTypes.termMark")}
      </Label>
    </div>
  )
  const reload = (stored: { data: Record<string, unknown> }) => {
    setInitial(isMarkedTermClass(stored.data))
    setMarked(isMarkedTermClass(stored.data))
  }
  return (
    <EntryForm
      slug={slug}
      target={target}
      properties={properties}
      context={context}
      shape={{ header, changed, shown, prepare, onReload: reload }}
      onDone={onDone}
      onDirtyChange={onDirtyChange}
    />
  )
}
