import { useId } from "react"
import { useTranslation } from "react-i18next"
import { FieldShell } from "@/components/record-form/field-shell"
import { useFormState } from "@/components/record-form/form-context"
import { ReferenceField } from "@/components/record-form/reference-field"
import { ScalarField } from "@/components/record-form/scalar-field"
import { useItemKeys } from "@/components/record-form/use-item-keys"
import {
  childUi,
  children,
  getAt,
  langText,
  pointer,
  refKind,
  type Json,
  type Path,
  type Schema,
  type Ui,
} from "@/components/record-form/schema"
import { isVisible } from "@/components/record-form/visibility"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/** Inline sections nest this deep on one page; deeper ones open as their own view (ADR-0022). */
export const MAX_INLINE_DEPTH = 3

type NodeProps = { path: Path; schema: Schema; ui: Ui; depth: number }

const VALUE_KEY = "@value"

function isSection(ui: Ui): boolean {
  return ui["ui:relation"] === "part"
}

/** The children of an object node under the obligation filter; hidden ones behind "show N more fields". */
export function Container({ path, schema, ui, depth, scope }: NodeProps & { scope?: string }) {
  const { t } = useTranslation()
  const state = useFormState()
  const at = scope ?? pointer(path) // the key of "show more"; groups of the root container use their own
  const keys = children(ui).filter((key) => schema.properties?.[key])
  const value = getAt(state.data, path) as Record<string, Json> | undefined
  const visible = keys.filter((key) => isVisible(childUi(ui, key), value?.[key], pointer([...path, key]), state))
  const hidden = keys.length - visible.length
  const expanded = state.expanded.has(at)
  return (
    <div className="grid gap-4">
      {(expanded ? keys : visible).map((key) => (
        <NodeField
          key={key}
          path={[...path, key]}
          schema={schema.properties![key]}
          ui={childUi(ui, key)}
          depth={depth}
        />
      ))}
      {hidden > 0 && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="justify-self-start px-0"
          onClick={() => state.toggleExpanded(at)}
        >
          {expanded ? t("recordForm.showFewer") : t("recordForm.showMore", { count: hidden })}
        </Button>
      )}
    </div>
  )
}

function SectionFrame({
  ui,
  children: body,
  actions,
}: {
  ui: Ui
  children: React.ReactNode
  actions?: React.ReactNode
}) {
  const { t, i18n } = useTranslation()
  const obligation = ui["ui:obligation"]
  return (
    <fieldset className="grid gap-4 rounded-md border p-4">
      <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
        {langText(ui["ui:title"], i18n.language)}
        {obligation && obligation !== "optional" && (
          <Badge variant="secondary">{t(`recordForm.levels.${obligation}`)}</Badge>
        )}
      </legend>
      {langText(ui["ui:description"], i18n.language) && (
        <p className="-mt-2 text-xs whitespace-pre-line text-muted-foreground">
          {langText(ui["ui:description"], i18n.language)}
        </p>
      )}
      {body}
      {actions}
    </fieldset>
  )
}

/** One object value: a section (framed), an intermediate step (no frame) or a field with inner steps (`@value` + children). */
function ObjectNode({ path, schema, ui, depth }: NodeProps) {
  const { t } = useTranslation()
  const { focus } = useFormState()
  const id = useId()
  if (isSection(ui)) {
    if (depth + 1 > MAX_INLINE_DEPTH) {
      return (
        <SectionFrame ui={ui}>
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => focus(path)}>
            {t("recordForm.open")}
          </Button>
        </SectionFrame>
      )
    }
    return (
      <SectionFrame ui={ui}>
        <Container path={path} schema={schema} ui={ui} depth={depth + 1} />
      </SectionFrame>
    )
  }
  const own = schema.properties?.[VALUE_KEY]
  if (own && ui["ui:widget"]) {
    return (
      <div className="grid gap-3">
        <FieldShell id={id} at={pointer([...path, VALUE_KEY])} ui={ui}>
          {(describedBy) => (
            <ScalarField id={id} path={[...path, VALUE_KEY]} schema={own} ui={ui} describedBy={describedBy} />
          )}
        </FieldShell>
        <div className="border-l pl-4">
          <Container path={path} schema={schema} ui={ui} depth={depth} />
        </div>
      </div>
    )
  }
  return <Container path={path} schema={schema} ui={ui} depth={depth} />
}

/** A repeating step: one entry per item, add/remove for editors. */
function RepeatNode({ path, schema, ui, depth }: NodeProps) {
  const { t } = useTranslation()
  const { data, set, readOnly } = useFormState()
  const id = useId()
  const items = (getAt(data, path) as Json[] | undefined) ?? []
  const { keys, removed } = useItemKeys(items.length)
  const itemSchema = schema.items ?? {}
  const itemUi: Ui = { ...(ui.items ?? {}), ...pick(ui) }
  const objectItems = itemSchema.type === "object"
  const add = () => set(path, [...items, objectItems ? {} : undefined])
  const remove = (index: number) => {
    removed(index)
    set(
      path,
      items.filter((_, i) => i !== index)
    )
  }
  const body = (
    <div className="grid gap-3">
      {items.map((_, index) => (
        <div key={keys[index]} className="grid gap-2 rounded-md border border-dashed p-3">
          <ItemNode path={[...path, index]} schema={itemSchema} ui={itemUi} depth={depth} id={`${id}-${keys[index]}`} />
          {!readOnly && (
            <Button type="button" variant="ghost" size="sm" className="justify-self-end" onClick={() => remove(index)}>
              {t("recordForm.remove")}
            </Button>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={add}>
          {t("recordForm.add")}
        </Button>
      )}
      {readOnly && !items.length && <p className="text-xs text-muted-foreground">{t("common.none")}</p>}
    </div>
  )
  if (isSection(ui)) return <SectionFrame ui={ui}>{body}</SectionFrame>
  return (
    <FieldShell id={id} at={pointer(path)} ui={ui} labelled={false}>
      {() => body}
    </FieldShell>
  )
}

/** The field settings of a repeating node that its items need (widget, options, bindings, target class), not its title. */
function pick(ui: Ui): Ui {
  const {
    "ui:widget": widget,
    "ui:options": options,
    "ui:bindings": bindings,
    "ui:targetClass": targetClass,
    "ui:relation": relation,
  } = ui
  return Object.fromEntries(
    Object.entries({
      "ui:widget": widget,
      "ui:options": options,
      "ui:bindings": bindings,
      "ui:targetClass": targetClass,
      "ui:relation": relation,
    }).filter(([, v]) => v !== undefined)
  ) as Ui
}

function ItemNode({ path, schema, ui, depth, id }: NodeProps & { id: string }) {
  if (schema.type === "object") {
    const inner = { ...ui, "ui:relation": undefined }
    return isSection(ui) && depth + 1 > MAX_INLINE_DEPTH ? (
      <ObjectNode path={path} schema={schema} ui={ui} depth={depth} />
    ) : (
      <ObjectNode path={path} schema={schema} ui={inner} depth={isSection(ui) ? depth + 1 : depth} />
    )
  }
  if (refKind(schema) === "reference") return <ReferenceField id={id} path={path} ui={ui} />
  return <ScalarField id={id} path={path} schema={schema} ui={ui} />
}

/** Any node of the generated schema (WP-017 constructs): dispatches on the schema and UI schema. */
export function NodeField({ path, schema, ui, depth }: NodeProps) {
  const id = useId()
  if (schema.type === "array") return <RepeatNode path={path} schema={schema} ui={ui} depth={depth} />
  if (schema.type === "object") return <ObjectNode path={path} schema={schema} ui={ui} depth={depth} />
  const at = pointer(path)
  if (refKind(schema) === "reference") {
    return (
      <FieldShell id={id} at={at} ui={ui}>
        {(d) => <ReferenceField id={id} path={path} ui={ui} describedBy={d} />}
      </FieldShell>
    )
  }
  return (
    <FieldShell id={id} at={at} ui={ui}>
      {(d) => <ScalarField id={id} path={path} schema={schema} ui={ui} describedBy={d} />}
    </FieldShell>
  )
}
