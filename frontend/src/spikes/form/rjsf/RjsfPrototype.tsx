/** WP-019 prototype A: RJSF 6 with the shadcn theme, our picker/reference stubs as custom fields, warnings via formContext. */
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Form, Templates } from "@rjsf/shadcn"
import type { FieldProps, FieldTemplateProps, RJSFSchema, UiSchema } from "@rjsf/utils"
import validator from "@rjsf/validator-ajv8"
import { ConceptPicker } from "../ConceptPicker"
import { ReferencePicker } from "../ReferencePicker"
import structure from "../fixtures/structure.schema.json"
import ui from "../fixtures/ui.schema.json"
import { recordValidator } from "../validation"

type Json = Record<string, unknown>
const ThemeFieldTemplate = Templates.FieldTemplate!
// Object-valued inputs are RJSF *fields* (ui:field), not widgets; widgets only exist for scalar types.
const OBJECT_WIDGETS: Record<string, string> = { picker: "concept", reference: "reference" }

/** Our UI schema → RJSF uiSchema: lang maps to the current language, object widgets to ui:field, our widget names to RJSF's. */
function toRjsf(node: Json, language: string): UiSchema {
  const out: Json = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === "ui:title" || key === "ui:enumNames") {
      const map = value as Record<string, unknown>
      out[key] = map[language] ?? Object.values(map)[0]
    } else if (key === "ui:widget" && typeof value === "string" && value in OBJECT_WIDGETS) {
      out["ui:field"] = OBJECT_WIDGETS[value]
    } else if (key === "ui:widget") {
      out[key] = { text: "text", number: "updown", date: "date", select: "select" }[value as string] ?? value
    } else {
      out[key] = value && typeof value === "object" && !Array.isArray(value) ? toRjsf(value as Json, language) : value
    }
  }
  return out as UiSchema
}

/** RJSF field ids are "root_object_identifier_value"; ajv paths are "/object/identifier/value". */
const idFor = (path: string) => "root" + path.replaceAll("/", "_")

function ConceptField({ fieldPathId, formData, onChange }: FieldProps) {
  return <ConceptPicker id={fieldPathId.$id} value={formData} onChange={(v) => onChange(v, fieldPathId.path)} />
}

function ReferenceField({ fieldPathId, formData, onChange }: FieldProps) {
  return <ReferencePicker id={fieldPathId.$id} value={formData} onChange={(v) => onChange(v, fieldPathId.path)} />
}

/** The theme's field template plus a non-blocking hint below fields with a conformance issue. */
function FieldWithHint(props: FieldTemplateProps) {
  const { t } = useTranslation()
  const hinted: Set<string> = props.registry.formContext?.hinted ?? new Set()
  const hint = hinted.has(props.id) ? (
    <p className="text-xs text-muted-foreground" role="note">
      {t("form.missing")}
    </p>
  ) : null
  return <ThemeFieldTemplate {...props} help={<>{props.help}{hint}</>} />
}

export function RjsfPrototype({ onSave }: { onSave?: (data: Json) => void }) {
  const { i18n } = useTranslation()
  const [data, setData] = useState<Json>({})
  const uiSchema = useMemo(() => toRjsf(ui as Json, i18n.language), [i18n.language])
  const hinted = useMemo(() => new Set(recordValidator.conformanceIssues(data).map((f) => idFor(f.path))), [data])
  return (
    <Form
      schema={structure as RJSFSchema}
      uiSchema={uiSchema}
      validator={validator}
      formData={data}
      onChange={(e) => setData(e.formData)}
      onSubmit={(e) => onSave?.(e.formData)}
      fields={{ concept: ConceptField, reference: ReferenceField }}
      templates={{ FieldTemplate: FieldWithHint }}
      formContext={{ hinted }}
      // RJSF would otherwise turn absent objects into {} (e.g. material), hiding "missing" hints.
      experimental_defaultFormStateBehavior={{ emptyObjectFields: "skipEmptyDefaults" }}
      liveValidate="onChange"
      showErrorList={false}
      noHtml5Validate
    />
  )
}
