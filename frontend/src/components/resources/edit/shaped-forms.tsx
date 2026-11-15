import { useId } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut } from "@/api/app/types.gen"
import { ValueTypeChoice, type ValueChoice } from "@/components/ontology/value-type-choice"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { useTerms } from "@/components/resources/edit/use-editor"
import { EntryForm, type Attempt, type Target } from "@/components/resources/edit/entry-form"
import { rootIn, useShapeValue, withoutKey, type Entry } from "@/components/resources/edit/use-shape-value"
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
  target: Target
  properties: PropertyOut[]
  onDone: (localId: string | null) => void
  onDirtyChange?: (dirty: boolean) => void
  /** A released property refused a new kind (409 `resource.type_released`): start a new property from what was entered (D4). */
  onReplace?: (attempt: Attempt) => void
}

/** The stored property's reverse name, stated here or on the other property (WP-133). */
function reverseOf(target: Target): Ref | null {
  return "resource" in target
    ? ((target.resource.data.inverseOf as Ref | undefined) ??
        (target.resource.inverse as Ref | null | undefined) ??
        null)
    : null
}

function choiceOf(entry: Entry, terms: TermClasses, fresh: boolean): ValueChoice {
  if (fresh && refIds(entry.data.range).length === 0) return { id: "text", classes: [] }
  const id = valueTypeOf(entry, terms.terms)
  return { id, classes: id === "term" || id === "thing" ? (entry.data.range as Ref[]) : [] }
}

/** A property: "What is entered here?" replaces the raw type switch and the range input (WP-124); the rest is the registry form. */
export function PropertyForm({ target, properties, onDone, onDirtyChange, onReplace }: Props) {
  const { t } = useTranslation()
  const terms = useTerms()
  const fresh = !("resource" in target)
  const shape = useShapeValue(target, (entry) => choiceOf(entry, terms, fresh))
  const { entry, value: choice } = shape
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
  const header = <ValueTypeChoice value={choice} onChange={shape.setValue} reverse={reverseOf(target)} />
  const notice = (error: unknown, attempt: Attempt | null) => {
    const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined
    if (code !== "resource.type_released" || !attempt || !onReplace) return null
    return (
      <Button type="button" variant="outline" className="justify-self-start" onClick={() => onReplace(attempt)}>
        {t("valueTypes.replace")}
      </Button>
    )
  }
  return (
    <EntryForm
      target={target}
      properties={properties.filter((p) => p.name !== "range" && !(p.name === "inverseOf" && isPlainValue(choice.id)))}
      shape={{ header, changed: shape.changed, prepare, notice, onReload: shape.reload }}
      onDone={onDone}
      onDirtyChange={onDirtyChange}
    />
  )
}

/** A class: "Its entries are terms from a vocabulary" sets or removes the term root among its superclasses (ADR-0029 § 4). */
export function ClassForm({ target, properties, onDone, onDirtyChange }: Omit<Props, "onReplace">) {
  const { t } = useTranslation()
  const id = useId()
  const terms = useTerms()
  const shape = useShapeValue(target, (entry) => isMarkedTermClass(entry.data))
  const { entry, value: marked } = shape
  const kept = rootIn(entry.data.subClassOf)
  const shown = (data: Record<string, unknown>) =>
    "subClassOf" in data ? withoutKey(data, "subClassOf", withTermMark(data.subClassOf, false, "")) : data
  const prepare = (data: Record<string, unknown>): Attempt => ({
    type: entry.type,
    data: withoutKey(data, "subClassOf", withTermMark(data.subClassOf, marked, kept ?? terms.root)),
  })
  const header = (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={marked} onCheckedChange={(next) => shape.setValue(next === true)} />
      <Label htmlFor={id} className="font-normal">
        {t("valueTypes.termMark")}
      </Label>
    </div>
  )
  return (
    <EntryForm
      target={target}
      properties={properties}
      shape={{ header, changed: shape.changed, shown, prepare, onReload: shape.reload }}
      onDone={onDone}
      onDirtyChange={onDirtyChange}
    />
  )
}
