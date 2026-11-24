import { useState } from "react"
import { useTranslation } from "react-i18next"
import { PlusIcon, XIcon } from "lucide-react"
import { BasedOnDialog } from "@/components/ontology/based-on-dialog"
import { PropertyValue } from "@/components/resources/property-value"
import { useEditor } from "@/components/resources/edit/use-editor"
import { Button } from "@/components/ui/button"
import { LangText } from "@/components/values/lang-text"
import type { ElementKind, ReusingProject } from "@/hooks/use-reuse"
import type { Ref } from "@/lib/resource-form"

type Props = {
  label: string
  value: unknown
  onChange: (next: unknown) => void
  error?: string
  kind: ElementKind
  project: ReusingProject
}

/** The model a chosen parent comes from: a built-on one by its title, else this data model when the entry is in it. */
function ModelName({ item, project }: { item: Ref; project: ReusingProject }) {
  const { builtOn, context } = useEditor()
  const id = item.ref ?? item.uri ?? ""
  const from = builtOn?.elements.find((e) => e.uri === id)?.from
  const title = from?.title ?? (item.ref && context.tree?.nodes.has(item.ref) ? project.title : null)
  if (!title) return null
  return (
    <span className="text-xs text-muted-foreground">
      <LangText value={title} />
      {from && ` ${from.version}`}
    </span>
  )
}

/** "Based on" (WP-159): the chosen parents as chips with their model's name, and "+ Based on …", which opens the dialog. One class
 * may be based on several; the values are the `{ref}`/`{uri}` references of the hierarchy field. */
export function BasedOnField({ label, value, onChange, error, kind, project }: Props) {
  const { t } = useTranslation()
  const { refs } = useEditor()
  const [open, setOpen] = useState(false)
  const items = (Array.isArray(value) ? value : value ? [value] : []) as Ref[]
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {items.map((item, index) => (
            <li key={index} className="flex items-center gap-1 rounded-full border py-0.5 pr-0.5 pl-2 text-sm">
              <PropertyValue value={item} refs={refs} />
              <ModelName item={item} project={project} />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-6"
                aria-label={t("resources.form.remove", { label, n: index + 1 })}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={() => setOpen(true)}>
        <PlusIcon />
        {t("basedOn.add")}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {open && (
        <BasedOnDialog
          kind={kind}
          project={project}
          chosen={items}
          onPick={(ref) => {
            onChange([...items, ref])
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </fieldset>
  )
}
