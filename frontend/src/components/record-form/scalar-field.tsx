import { useTranslation } from "react-i18next"
import { useFormState } from "@/components/record-form/form-context"
import { getAt, type Json, type Path, type Schema, type Ui } from "@/components/record-form/schema"
import { ChoiceField } from "@/components/record-form/choice-field"
import { DateField } from "@/components/record-form/date-field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { VocabularyPicker } from "@/components/vocabulary-picker/vocabulary-picker"
import type { ConceptValue } from "@/components/vocabulary-picker/types"

type Props = { id: string; path: Path; schema: Schema; ui: Ui; describedBy?: string }
type ValueProps = Omit<Props, "path"> & { value: Json; change: (next: Json) => void; readOnly: boolean }

/** The kind of value a choice stores. */
function choiceKind(schema: Schema): "boolean" | "number" | "string" {
  if (schema.type === "boolean") return "boolean"
  return schema.type === "number" || schema.type === "integer" ? "number" : "string"
}

/** The input of one value: text, textarea, number, date (calendar), choice (radio/select, yes/no), URI, text-or-URI, or a concept. */
export function ScalarField({ id, path, schema, ui, describedBy }: Props) {
  const { data, set, readOnly } = useFormState()
  const value = getAt(data, path)
  const change = (next: Json) => set(path, next)
  if (schema.$ref === "#/$defs/concept") {
    return (
      <VocabularyPicker
        id={id}
        value={value as ConceptValue | undefined}
        onChange={change}
        bindings={ui["ui:bindings"] ?? []}
        disabled={readOnly}
      />
    )
  }
  if (ui["ui:options"]?.length || schema.type === "boolean") {
    return (
      <ChoiceField
        id={id}
        value={value}
        options={ui["ui:options"] ?? []}
        kind={choiceKind(schema)}
        onChange={change}
        disabled={readOnly}
        describedBy={describedBy}
      />
    )
  }
  return (
    <TypedValue
      id={id}
      schema={schema}
      ui={ui}
      describedBy={describedBy}
      value={value}
      change={change}
      readOnly={readOnly}
    />
  )
}

/** A value typed in: date (calendar), textarea, number, URI or text. */
function TypedValue({ id, schema, ui, describedBy, value, change, readOnly }: ValueProps) {
  const { t } = useTranslation()
  const widget = ui["ui:widget"] ?? "text"
  if (widget === "date") {
    return (
      <DateField
        id={id}
        value={value as string | undefined}
        onChange={change}
        readOnly={readOnly}
        describedBy={describedBy}
      />
    )
  }
  if (widget === "textarea") {
    return (
      <Textarea
        id={id}
        value={(value as string | undefined) ?? ""}
        readOnly={readOnly}
        aria-describedby={describedBy}
        onChange={(e) => change(e.target.value)}
      />
    )
  }
  const numeric = schema.type === "number" || schema.type === "integer"
  return (
    <Input
      id={id}
      aria-describedby={describedBy}
      readOnly={readOnly}
      type={numeric ? "number" : "text"}
      step={schema.type === "integer" ? 1 : "any"}
      inputMode={numeric ? "decimal" : undefined}
      placeholder={schema.format === "uri" ? t("recordForm.uriPlaceholder") : undefined}
      value={value === undefined || value === null ? "" : String(value)}
      onChange={(e) => change(e.target.value === "" ? undefined : numeric ? Number(e.target.value) : e.target.value)}
    />
  )
}
