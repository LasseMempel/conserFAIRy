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

/** The input of one value: text, textarea, number, date (calendar), choice (radio/select, yes/no), URI, text-or-URI, or a concept. */
export function ScalarField({ id, path, schema, ui, describedBy }: Props) {
  const { t } = useTranslation()
  const { data, set, readOnly } = useFormState()
  const value = getAt(data, path)
  const change = (next: Json) => set(path, next)
  const widget = ui["ui:widget"] ?? "text"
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
    const kind =
      schema.type === "boolean"
        ? "boolean"
        : schema.type === "number" || schema.type === "integer"
          ? "number"
          : "string"
    return (
      <ChoiceField
        id={id}
        value={value}
        options={ui["ui:options"] ?? []}
        kind={kind}
        onChange={change}
        disabled={readOnly}
        describedBy={describedBy}
      />
    )
  }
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
