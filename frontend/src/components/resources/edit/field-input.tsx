import { useId, type ReactNode } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LangInputs } from "@/components/profile-editor/lang-inputs"
import type { RefHandler } from "@/components/resources/property-value"
import { useEditor } from "@/components/resources/edit/use-editor"
import { AgentListInput, LangListInput, TextListInput } from "@/components/resources/edit/list-inputs"
import { BasedOnField } from "@/components/ontology/based-on-field"
import { RefInput } from "@/components/resources/edit/ref-input"
import { ReverseNameInput, type ReverseContext } from "@/components/resources/edit/reverse-name-input"
import type { ReusingProject, ReuseSearch } from "@/hooks/use-reuse"
import { BASED_ON_KINDS } from "@/lib/based-on"
import type { LangMap } from "@/lib/lang"
import { isMultiline, type Agent, type FormField, type Ref } from "@/lib/resource-form"
import type { Tree } from "@/lib/tree"

/** `reuse`: the built-on releases a reference may also come from (WP-119); `reverse`: the stored property being edited (WP-133);
 * `ontology`: the data model of an ontology editor, whose parents are chosen with "Based on" (WP-159). */
export type FieldContext = {
  languages: string[]
  tree?: Tree
  refs: RefHandler
  self: string | null
  reuse?: ReuseSearch
  reverse?: ReverseContext
  ontology?: ReusingProject
}
type Props = {
  field: FormField
  label: string
  value: unknown
  onChange: (next: unknown) => void
  error?: string
}

/** A field of several inputs: its label as legend, the server's error below. */
function Group({ label, error, children }: { label?: string; error?: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-1">
      {label && <legend className="mb-1 text-sm font-medium">{label}</legend>}
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  )
}

function TextInput({
  label,
  type,
  value,
  onChange,
  error,
}: {
  label: string
  type: string
  value: string
  onChange: (next: string) => void
  error?: string
}) {
  const id = useId()
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** A language text, one or several per language. */
function LangField({ field, label, value, onChange, error }: Props) {
  const { context } = useEditor()
  if (field.multi) {
    return (
      <Group error={error}>
        <LangListInput
          legend={label}
          value={value as Record<string, string[]>}
          onChange={onChange}
          languages={context.languages}
          multiline={isMultiline(field)}
        />
      </Group>
    )
  }
  return (
    <LangInputs
      legend={label}
      value={value as LangMap}
      onChange={onChange}
      languages={context.languages}
      multiline={isMultiline(field)}
      error={error}
    />
  )
}

/** A reference, or the reverse name of the stored property being edited (WP-133). */
function RefField({ field, label, value, onChange, error }: Props) {
  const { context } = useEditor()
  return (
    <Group label={label} error={error}>
      {field.name === "inverseOf" && context.reverse ? (
        <ReverseNameInput
          label={label}
          value={value as Ref | null}
          onChange={onChange}
          reverse={context.reverse}
          languages={context.languages}
          tree={context.tree}
          refs={context.refs}
          self={context.self}
        />
      ) : (
        <RefInput
          label={label}
          value={value as Ref | Ref[] | null}
          multi={field.multi}
          onChange={onChange}
          tree={context.tree}
          refs={context.refs}
          self={context.self}
          reuse={context.reuse && { field: field.name, search: context.reuse }}
        />
      )}
    </Group>
  )
}

/** An agent, a web address or a plain text, one or several. */
function PlainField({ field, label, value, onChange, error }: Props) {
  if (field.kind === "agent") {
    const agents = field.multi ? (value as Agent[]) : value ? [value as Agent] : []
    return (
      <Group label={label} error={error}>
        <AgentListInput
          label={label}
          value={agents}
          onChange={(next) => onChange(field.multi ? next : (next[0] ?? null))}
        />
      </Group>
    )
  }
  const type = field.kind === "uri" ? "url" : "text"
  if (field.multi) {
    return (
      <Group label={label} error={error}>
        <TextListInput label={label} value={value as string[]} onChange={onChange} type={type} />
      </Group>
    )
  }
  return <TextInput label={label} type={type} value={value as string} onChange={onChange} error={error} />
}

/** The input for one registry property, chosen by its kind (literal, web address, agent, reference) and its lang/multi flags; the
 * languages, tree and references come from the enclosing editor (`useEditor`). */
export function FieldInput(props: Props) {
  const { field } = props
  const { context } = useEditor()
  if (field.lang) return <LangField {...props} />
  const basedOn = BASED_ON_KINDS[field.name]
  if (basedOn && context.ontology) return <BasedOnField {...props} kind={basedOn} project={context.ontology} />
  if (field.kind === "ref" || (field.name === "inverseOf" && context.reverse)) return <RefField {...props} />
  return <PlainField {...props} />
}
