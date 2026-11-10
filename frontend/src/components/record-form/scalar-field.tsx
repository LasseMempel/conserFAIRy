import { useTranslation } from "react-i18next"
import { useFormState } from "@/components/record-form/form-context"
import { getAt, type Json, type Path, type Schema, type Ui } from "@/components/record-form/schema"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { VocabularyPicker } from "@/components/vocabulary-picker/vocabulary-picker"
import type { ConceptValue } from "@/components/vocabulary-picker/types"
import { shortUri } from "@/lib/urls"

type Props = { id: string; path: Path; schema: Schema; ui: Ui; describedBy?: string }

/** Options of a `select` field (`sh:in` IRIs), shown by local name; the stored value is the IRI. */
function OptionSelect({ id, value, options, onChange, disabled, describedBy }: {
  id: string; value: string | undefined; options: string[]; onChange: (v: string | undefined) => void; disabled: boolean; describedBy?: string
}) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2">
      <Select value={value ?? ""} onValueChange={(next) => onChange(next || undefined)} disabled={disabled}>
        <SelectTrigger id={id} aria-describedby={describedBy} className="w-64">
          <SelectValue placeholder={t("recordForm.choose")} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option} value={option}>{shortUri(option)}</SelectItem>)}
          {value && !options.includes(value) && <SelectItem value={value}>{shortUri(value)}</SelectItem>}
        </SelectContent>
      </Select>
      {value && !disabled && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)}>{t("recordForm.clear")}</Button>}
    </div>
  )
}

/** The input of one value: text, textarea, number, date, checkbox, select, URI, text-or-URI, or a concept via the picker. */
export function ScalarField({ id, path, schema, ui, describedBy }: Props) {
  const { t } = useTranslation()
  const { data, set, readOnly } = useFormState()
  const value = getAt(data, path)
  const change = (next: Json) => set(path, next)
  const widget = ui["ui:widget"] ?? "text"
  if (schema.$ref === "#/$defs/concept") {
    return <VocabularyPicker id={id} value={value as ConceptValue | undefined} onChange={change} bindings={ui["ui:bindings"] ?? []}
      disabled={readOnly} />
  }
  if (widget === "select" && ui["ui:options"]?.length) {
    return <OptionSelect id={id} value={value as string | undefined} options={ui["ui:options"]} onChange={change} disabled={readOnly}
      describedBy={describedBy} />
  }
  if (schema.type === "boolean") {
    return <Checkbox id={id} checked={value === true} disabled={readOnly} aria-describedby={describedBy}
      onCheckedChange={(checked) => change(checked === true ? true : undefined)} />
  }
  if (widget === "textarea") {
    return <Textarea id={id} value={(value as string | undefined) ?? ""} readOnly={readOnly} aria-describedby={describedBy}
      onChange={(e) => change(e.target.value)} />
  }
  const numeric = schema.type === "number" || schema.type === "integer"
  return (
    <Input id={id} aria-describedby={describedBy} readOnly={readOnly}
      type={numeric ? "number" : "text"} step={schema.type === "integer" ? 1 : "any"} inputMode={numeric ? "decimal" : undefined}
      placeholder={widget === "date" ? t("recordForm.datePlaceholder") : schema.format === "uri" ? t("recordForm.uriPlaceholder") : undefined}
      value={value === undefined || value === null ? "" : String(value)}
      onChange={(e) => change(e.target.value === "" ? undefined : numeric ? Number(e.target.value) : e.target.value)} />
  )
}
