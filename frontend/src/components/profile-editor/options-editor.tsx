import { useId, useState } from "react"
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { LangInputs } from "@/components/profile-editor/lang-inputs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ProfileOption } from "@/lib/profile-draft"

/**
 * The allowed values of a choice field (WP-069 `{value, label}`). Literal values are shown as they are; web-address values
 * (uri/concept fields) get labels in German and English, their address is a technical detail.
 */
export function OptionsEditor({
  options,
  iri,
  onChange,
  disabled,
}: {
  options: ProfileOption[]
  iri: boolean
  onChange: (next: ProfileOption[]) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const [draft, setDraft] = useState("")
  const swap = (i: number, j: number) => {
    const next = [...options]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  const add = () => {
    const value = draft.trim()
    if (!value || options.some((o) => o.value === value)) return
    onChange([...options, { value, label: {} }])
    setDraft("")
  }
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">{t("designer.options")}</legend>
      {!options.length && <p className="text-xs text-muted-foreground">{t("designer.noOptions")}</p>}
      <ol className="grid gap-3">
        {options.map((option, i) => (
          <li key={option.value} className="grid gap-2 rounded-md border p-2">
            <div className="flex items-center gap-1">
              <span
                className={
                  iri
                    ? "min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground"
                    : "min-w-0 flex-1 truncate text-sm"
                }
                title={option.value}
              >
                {option.value}
              </span>
              {!disabled && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    disabled={i === 0}
                    aria-label={t("designer.moveUp")}
                    onClick={() => swap(i, i - 1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    disabled={i === options.length - 1}
                    aria-label={t("designer.moveDown")}
                    onClick={() => swap(i, i + 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t("designer.removeOption")}
                    onClick={() => onChange(options.filter((_, j) => j !== i))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </>
              )}
            </div>
            {iri && (
              <LangInputs
                legend={t("designer.label")}
                value={option.label}
                disabled={disabled}
                onChange={(label) => onChange(options.map((o, j) => (j === i ? { ...o, label } : o)))}
              />
            )}
          </li>
        ))}
      </ol>
      {!disabled && (
        <div className="grid gap-1">
          <Label htmlFor={`${id}-new`} className="text-xs font-normal text-muted-foreground">
            {iri ? t("designer.optionValueIri") : t("designer.optionValue")}
          </Label>
          <div className="flex gap-2">
            <Input
              id={`${id}-new`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  add()
                }
              }}
            />
            <Button type="button" variant="outline" onClick={add}>
              {t("designer.addOption")}
            </Button>
          </div>
        </div>
      )}
    </fieldset>
  )
}
