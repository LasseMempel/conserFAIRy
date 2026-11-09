/** WP-019 prototype B: own renderer over the same schemas, react-hook-form for state, shadcn inputs, ajv for both schemas. */
import { createContext, useContext, useMemo } from "react"
import { Controller, useFieldArray, useForm, useWatch, type Control } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ConceptPicker } from "../ConceptPicker"
import { ReferencePicker } from "../ReferencePicker"
import { label } from "../fixtures/stubs"
import structure from "../fixtures/structure.schema.json"
import ui from "../fixtures/ui.schema.json"
import { recordValidator } from "../validation"

type Json = Record<string, unknown>
type Schema = { type?: string; properties?: Record<string, Schema>; items?: Schema; enum?: string[]; $ref?: string }
type Ui = Json & { "ui:order"?: string[]; "ui:title"?: Record<string, string>; "ui:widget"?: string; items?: Ui }

const MAX_INLINE_DEPTH = 3 // ADR-0003
const Findings = createContext<{ errors: Set<string>; hints: Set<string> }>({ errors: new Set(), hints: new Set() })

/** react-hook-form names use dots ("object.identifier.value", "dimensions.0.value"); ajv uses JSON pointers. */
const nameFor = (pointer: string) => pointer.slice(1).replaceAll("/", ".")

function resolve(schema: Schema): Schema {
  return schema.$ref ? (structure.definitions as Record<string, Schema>)[schema.$ref.split("/").pop()!] : schema
}

function FieldShell({ name, title, children }: { name: string; title: string; children: React.ReactNode }) {
  const { t } = useTranslation()
  const { errors, hints } = useContext(Findings)
  const describedBy = errors.has(name) || hints.has(name) ? `${name}-msg` : undefined
  return (
    <div className="flex flex-col gap-1.5" aria-describedby={describedBy}>
      <Label htmlFor={name} className={errors.has(name) ? "text-destructive" : undefined}>{title}</Label>
      {children}
      {errors.has(name) && <p id={`${name}-msg`} className="text-xs text-destructive">{t("form.invalid")}</p>}
      {!errors.has(name) && hints.has(name) && (
        <p id={`${name}-msg`} className="text-xs text-muted-foreground" role="note">{t("form.missing")}</p>
      )}
    </div>
  )
}

function Scalar({ control, name, schema, ui: fieldUi }: { control: Control<Json>; name: string; schema: Schema; ui: Ui }) {
  const { i18n } = useTranslation()
  const widget = fieldUi["ui:widget"] ?? "text"
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        if (widget === "picker") return <ConceptPicker id={name} value={field.value as never} onChange={field.onChange} />
        if (widget === "reference") return <ReferencePicker id={name} value={field.value as never} onChange={field.onChange} />
        if (widget === "select") {
          const names = (fieldUi["ui:enumNames"] as Record<string, string[]>)?.[i18n.language] ?? schema.enum
          return (
            <select id={name} className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={(field.value as string) ?? ""} onChange={(e) => field.onChange(e.target.value || undefined)}>
              <option value="" />
              {schema.enum!.map((v, i) => <option key={v} value={v}>{names?.[i] ?? v}</option>)}
            </select>
          )
        }
        const number = widget === "number"
        return (
          <Input id={name} type={number ? "number" : widget === "date" ? "date" : "text"} value={(field.value as string) ?? ""}
            onChange={(e) => field.onChange(e.target.value === "" ? undefined : number ? Number(e.target.value) : e.target.value)} />
        )
      }}
    />
  )
}

function ArrayField({ control, name, schema, ui: fieldUi, depth }: FieldArgs) {
  const { t } = useTranslation()
  const { fields, append, remove } = useFieldArray({ control, name: name as never })
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border p-3">
      {fields.map((item, index) => (
        <div key={item.id} className="flex flex-col gap-2 border-b pb-3">
          <SchemaField control={control} name={`${name}.${index}`} schema={schema.items!} ui={fieldUi.items ?? {}} depth={depth} />
          <Button type="button" variant="ghost" onClick={() => remove(index)}>{t("form.remove")}</Button>
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => append({} as never)}>{t("form.add")}</Button>
    </fieldset>
  )
}

interface FieldArgs { control: Control<Json>; name: string; schema: Schema; ui: Ui; depth: number }

function SchemaField({ control, name, schema: raw, ui: fieldUi, depth }: FieldArgs) {
  const { i18n } = useTranslation()
  const schema = resolve(raw)
  const title = label(fieldUi["ui:title"], i18n.language)
  const isInput = typeof fieldUi["ui:widget"] === "string" || schema.type !== "object"
  if (schema.type === "array") {
    return <FieldShell name={name} title={title}><ArrayField control={control} name={name} schema={schema} ui={fieldUi} depth={depth} /></FieldShell>
  }
  if (isInput) {
    return <FieldShell name={name} title={title}><Scalar control={control} name={name} schema={schema} ui={fieldUi} /></FieldShell>
  }
  if (depth > MAX_INLINE_DEPTH) throw new Error(`Inline nesting deeper than ${MAX_INLINE_DEPTH} at ${name}; use a reference.`)
  const order = fieldUi["ui:order"] ?? Object.keys(schema.properties ?? {})
  const children = order.map((key) => (
    <SchemaField key={key} control={control} name={name ? `${name}.${key}` : key}
      schema={schema.properties![key]} ui={(fieldUi[key] as Ui) ?? {}} depth={depth + 1} />
  ))
  if (!name) return <>{children}</>
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      {children}
    </fieldset>
  )
}

/** Drops undefined values and empty objects/lists (react-hook-form registers `[]` for an untouched list). */
function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact)
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([k, v]) => [k, compact(v)] as const)
      .filter(([, v]) => v !== undefined && !(typeof v === "object" && v !== null && !Object.keys(v).length))
    return Object.fromEntries(entries)
  }
  return value
}

export function OwnPrototype({ onSave }: { onSave?: (data: Json) => void }) {
  const { t } = useTranslation()
  const { control, handleSubmit } = useForm<Json>({ defaultValues: {} })
  const data = compact(useWatch({ control })) as Json
  const findings = useMemo(() => ({
    errors: new Set(recordValidator.structureErrors(data).map((f) => nameFor(f.path))),
    hints: new Set(recordValidator.conformanceIssues(data).map((f) => nameFor(f.path))),
  }), [data])
  return (
    <Findings.Provider value={findings}>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(() => onSave?.(data))} noValidate>
        <SchemaField control={control} name="" schema={structure as Schema} ui={ui as Ui} depth={0} />
        <Button type="submit" disabled={findings.errors.size > 0}>{t("form.save")}</Button>
      </form>
    </Findings.Provider>
  )
}
