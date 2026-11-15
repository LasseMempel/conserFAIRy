import { useId, useState } from "react"
import { useTranslation } from "react-i18next"
import { ChoiceGroup, type Choice } from "@/components/choice-group"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { FieldContext } from "@/components/resources/edit/field-input"
import { RefInput } from "@/components/resources/edit/ref-input"
import { PropertyValue } from "@/components/resources/property-value"
import { CLASS, useCreateResource, useResourceTree } from "@/hooks/use-resources"
import type { TermClasses } from "@/hooks/use-term-classes"
import { toProblem } from "@/lib/api-errors"
import type { Ref } from "@/lib/resource-form"
import { pickNodes } from "@/lib/tree"
import { isPlainValue, refId, TERM_ROOTS, VALUE_TYPES, type ValueTypeId } from "@/lib/value-types"

/** The answer to "What is entered here?": a value type and, for a term or another thing, the classes (empty: any). */
export type ValueChoice = { id: ValueTypeId; classes: Ref[] }

/** Value types with a one-line example under their label. */
const HINTED = ["term", "thing", "other"] as const
type Hinted = (typeof HINTED)[number]

/** `reverse`: the property's reverse name, which a plain value ends (WP-150). */
type Props = {
  slug: string
  value: ValueChoice
  onChange: (next: ValueChoice) => void
  terms: TermClasses
  context: FieldContext
  reverse?: Ref | null
}

/** "New kind of term": a class marked as term class (ADR-0029 § 4), created on the spot and picked (D2). No nested form element. */
function NewTermClass({
  slug,
  root,
  language,
  onCreated,
}: {
  slug: string
  root: string
  language: string
  onCreated: (ref: Ref) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState("")
  const create = useCreateResource(slug)
  const submit = () => {
    const label = name.trim()
    if (!label) return
    create.mutateAsync({ type: CLASS, data: { label: { [language]: label }, subClassOf: [{ uri: root }] } }).then(
      (created) => {
        if (created.local_id) onCreated({ ref: created.local_id })
        setName("")
      },
      () => {}
    )
  }
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {t("valueTypes.newTermClassName")}
      </Label>
      <div className="flex gap-1">
        <Input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              submit()
            }
          }}
        />
        <Button type="button" size="sm" variant="outline" disabled={!name.trim() || create.isPending} onClick={submit}>
          {t("valueTypes.createTermClass")}
        </Button>
      </div>
      {create.error && <ProblemAlert problem={toProblem(create.error)} />}
    </div>
  )
}

/**
 * "What is entered here?" (WP-124): plain value types first; a term asks for a kind of term (term classes only, D2), another thing for
 * a class (several allowed, D3). No web addresses or OWL words here; "something else" appears only for an imported range.
 */
export function ValueTypeChoice({ slug, value, onChange, terms, context, reverse }: Props) {
  const { t, i18n } = useTranslation()
  const classes = useResourceTree(slug, CLASS, i18n.language.split("-")[0])
  const ids = VALUE_TYPES.map((v) => v.id).concat(value.id === "other" ? ["other"] : [])
  const choices: Choice<ValueTypeId>[] = ids.map((id) => ({
    value: id,
    label: t(`valueTypes.choices.${id}`),
    description: HINTED.includes(id as Hinted) ? t(`valueTypes.hints.${id as Hinted}`) : undefined,
  }))
  const picked = value.classes.filter((ref) => !TERM_ROOTS.includes(refId(ref) ?? ""))
  const setClasses = (next: Ref[]) => onChange({ ...value, classes: next })
  const term = value.id === "term"
  const tree = term ? pickNodes(classes.data, (id) => terms.terms.has(id)) : classes.data
  const label = t(term ? "valueTypes.termClass" : "valueTypes.thingClass")
  return (
    <div className="grid gap-3">
      <ChoiceGroup
        legend={t("valueTypes.question")}
        value={value.id}
        choices={choices}
        onChange={(id) => onChange({ id, classes: [] })}
      />
      {reverse && isPlainValue(value.id) && (
        <p className="text-sm">
          {t("valueTypes.reverseEnds")} <PropertyValue value={reverse} refs={context.refs} />
        </p>
      )}
      {(term || value.id === "thing") && (
        <fieldset className="grid gap-2 rounded-md border p-2">
          <legend className="px-1 text-sm font-medium">{label}</legend>
          <RefInput
            label={label}
            value={picked}
            multi
            onChange={(next) => setClasses(next as Ref[])}
            tree={tree}
            refs={context.refs}
            self={null}
            reuse={!term && context.reuse ? { field: "range", search: context.reuse } : undefined}
          />
          {picked.length === 0 && (
            <p className="text-xs text-muted-foreground">{t(term ? "valueTypes.anyTerm" : "valueTypes.everyThing")}</p>
          )}
          {term && (
            <NewTermClass
              slug={slug}
              root={terms.root}
              language={context.languages[0] ?? i18n.language.split("-")[0]}
              onCreated={(ref) => setClasses([...picked, ref])}
            />
          )}
        </fieldset>
      )}
    </div>
  )
}
