import { useId } from "react"
import { useTranslation } from "react-i18next"
import type { Json } from "@/components/record-form/schema"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pickLang, type LangMap } from "@/lib/lang"
import { shortUri } from "@/lib/urls"

/** One allowed value of a choice field (`ui:options`, WP-069): IRI or literal, with labels from the profile. */
export type ChoiceOption = { value: string; label?: LangMap }

/** Up to this many options are shown as a radio group, more as a select (a rendering rule, not a profile setting, WP-069 D5). */
const RADIO_LIMIT = 5
const NOT_STATED = "\u0000not-stated"

type Props = {
  id: string
  value: Json | undefined
  options: ChoiceOption[]
  onChange: (value: Json | undefined) => void
  disabled: boolean
  describedBy?: string
  /** The stored JSON type: yes/no fields store `true`/`false` (their options are made here), number fields numbers. */
  kind?: "string" | "number" | "boolean"
}

/** A pick-one field: a radio group (with "not stated") or a select; yes/no is the same control with Ja / Nein / not stated. */
export function ChoiceField({ id, value, options, onChange, disabled, describedBy, kind = "string" }: Props) {
  const { t, i18n } = useTranslation()
  const labelOf = (option: ChoiceOption) =>
    pickLang(option.label, i18n.language)?.text ??
    (/^[a-z][a-z0-9+.-]*:/i.test(option.value) ? shortUri(option.value) : option.value)
  const choices: { value: string; label: string }[] =
    kind === "boolean"
      ? [
          { value: "true", label: t("recordForm.yes") },
          { value: "false", label: t("recordForm.no") },
        ]
      : options.map((option) => ({
          value: kind === "number" ? String(Number(option.value)) : option.value,
          label: labelOf(option),
        }))
  const current = value === undefined || value === null ? undefined : String(value)
  const known = current === undefined || choices.some((c) => c.value === current)
  const all = known ? choices : [...choices, { value: current, label: shortUri(current) }] // legacy value outside the list stays visible
  const change = (next: string | undefined) =>
    onChange(
      next === undefined || next === NOT_STATED
        ? undefined
        : kind === "boolean"
          ? next === "true"
          : kind === "number"
            ? Number(next)
            : next
    )

  if (all.length <= RADIO_LIMIT) {
    return (
      <ChoiceRadios
        id={id}
        value={current}
        choices={all}
        onChange={change}
        disabled={disabled}
        describedBy={describedBy}
      />
    )
  }
  return (
    <div className="flex items-center gap-2">
      <Select value={current ?? ""} onValueChange={(next) => change(next || undefined)} disabled={disabled}>
        <SelectTrigger id={id} aria-describedby={describedBy} className="w-64">
          <SelectValue placeholder={t("recordForm.choose")} />
        </SelectTrigger>
        <SelectContent>
          {all.map((choice) => (
            <SelectItem key={choice.value} value={choice.value}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {current !== undefined && !disabled && (
        <Button type="button" variant="ghost" size="sm" onClick={() => change(undefined)}>
          {t("recordForm.clear")}
        </Button>
      )}
    </div>
  )
}

function ChoiceRadios({
  id,
  value,
  choices,
  onChange,
  disabled,
  describedBy,
}: {
  id: string
  value: string | undefined
  choices: { value: string; label: string }[]
  onChange: (next: string) => void
  disabled: boolean
  describedBy?: string
}) {
  const { t } = useTranslation()
  const prefix = useId()
  const items = [...choices, { value: NOT_STATED, label: t("recordForm.notStated") }]
  return (
    <RadioGroup
      id={id}
      aria-labelledby={`${id}-label`}
      aria-describedby={describedBy}
      value={value ?? NOT_STATED}
      onValueChange={onChange}
      disabled={disabled}
      className="flex flex-wrap gap-x-4 gap-y-2"
    >
      {items.map((choice, index) => (
        <div key={choice.value} className="flex items-center gap-2">
          <RadioGroupItem id={`${prefix}-${index}`} value={choice.value} />
          <Label
            htmlFor={`${prefix}-${index}`}
            className={choice.value === NOT_STATED ? "font-normal text-muted-foreground" : "font-normal"}
          >
            {choice.label}
          </Label>
        </div>
      ))}
    </RadioGroup>
  )
}
