import { useId, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { PlusIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { languageName } from "@/lib/lang"
import type { Agent } from "@/lib/resource-form"

/** Rows of one repeatable value with remove buttons and one "Add" button; `render` draws one row's inputs. */
function Rows<T>({
  label,
  items,
  onChange,
  empty,
  render,
}: {
  label: string
  items: T[]
  onChange: (next: T[]) => void
  empty: T
  render: (item: T, set: (next: T) => void, index: number) => ReactNode
}) {
  const { t } = useTranslation()
  const set = (index: number) => (next: T) => onChange(items.map((item, i) => (i === index ? next : item)))
  return (
    <div className="grid gap-1">
      {items.map((item, index) => (
        <div key={index} className="flex items-start gap-1">
          <div className="grid min-w-0 flex-1 gap-1">{render(item, set(index), index)}</div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t("resources.form.remove", { label, n: index + 1 })}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <XIcon />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="justify-self-start"
        onClick={() => onChange([...items, empty])}
      >
        <PlusIcon />
        {t("resources.form.add", { label })}
      </Button>
    </div>
  )
}

/** Plain texts or web addresses, one input each. */
export function TextListInput({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string
  value: string[]
  onChange: (next: string[]) => void
  type?: "text" | "url"
}) {
  const { t } = useTranslation()
  return (
    <Rows
      label={label}
      items={value}
      onChange={onChange}
      empty=""
      render={(item, set, index) => (
        <Input
          type={type}
          value={item}
          aria-label={`${label} ${index + 1}`}
          placeholder={type === "url" ? t("picker.uriPlaceholder") : undefined}
          onChange={(e) => set(e.target.value)}
        />
      )}
    />
  )
}

/** Several texts per language (e.g. other names, notes): one list per project language. */
export function LangListInput({
  legend,
  value,
  onChange,
  languages,
  multiline,
}: {
  legend: string
  value: Record<string, string[]>
  onChange: (next: Record<string, string[]>) => void
  languages: string[]
  multiline: boolean
}) {
  const { i18n } = useTranslation()
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {languages.map((lang) => {
        const label = `${legend} (${languageName(lang, i18n.language)})`
        return (
          <div key={lang} className="grid gap-1">
            <span className="text-xs text-muted-foreground">{languageName(lang, i18n.language)}</span>
            <Rows
              label={label}
              items={value[lang] ?? []}
              empty=""
              onChange={(next) => onChange({ ...value, [lang]: next })}
              render={(item, set, index) =>
                multiline ? (
                  <Textarea
                    lang={lang}
                    value={item}
                    aria-label={`${label} ${index + 1}`}
                    onChange={(e) => set(e.target.value)}
                  />
                ) : (
                  <Input
                    lang={lang}
                    value={item}
                    aria-label={`${label} ${index + 1}`}
                    onChange={(e) => set(e.target.value)}
                  />
                )
              }
            />
          </div>
        )
      })}
    </fieldset>
  )
}

function AgentRow({ agent, set }: { agent: Agent; set: (next: Agent) => void }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      <div className="grid gap-1">
        <Label htmlFor={`${id}-name`} className="text-xs font-normal text-muted-foreground">
          {t("resources.form.agentName")}
        </Label>
        <Input id={`${id}-name`} value={agent.name} onChange={(e) => set({ ...agent, name: e.target.value })} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-orcid`} className="text-xs font-normal text-muted-foreground">
          {t("resources.form.agentOrcid")}
        </Label>
        <Input
          id={`${id}-orcid`}
          value={agent.orcid ?? ""}
          placeholder="0000-0000-0000-0000"
          onChange={(e) => set({ ...agent, orcid: e.target.value })}
        />
      </div>
    </div>
  )
}

/** People or organisations: a name, and an ORCID iD if known (domain model § Project.metadata). */
export function AgentListInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: Agent[]
  onChange: (next: Agent[]) => void
}) {
  return (
    <Rows
      label={label}
      items={value}
      onChange={onChange}
      empty={{ name: "" }}
      render={(agent, set) => <AgentRow agent={agent} set={set} />}
    />
  )
}
