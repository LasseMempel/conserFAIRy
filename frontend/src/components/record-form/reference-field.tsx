import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useFormState } from "@/components/record-form/form-context"
import { getAt, type Path, type Ui } from "@/components/record-form/schema"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useIdentifierSuggestions, useRecords } from "@/hooks/use-records"
import { safeHttpUrl } from "@/lib/urls"

/** A reference value (ADR-0003, Q40): another record of this project, any URI, or a local/legacy identifier. */
type Reference = { ref: string } | { uri: string } | { identifier: string }
type Mode = "identifier" | "uri" | "ref"
const MODES: Mode[] = ["identifier", "uri", "ref"]

function modeOf(value: Reference | undefined): Mode {
  if (value && "uri" in value) return "uri"
  if (value && "ref" in value) return "ref"
  return "identifier"
}

function IdentifierInput({
  id,
  value,
  targetClass,
  onChange,
  describedBy,
}: {
  id: string
  value: string
  targetClass?: string
  onChange: (v: string) => void
  describedBy?: string
}) {
  const { t } = useTranslation()
  const { slug, readOnly } = useFormState()
  const [focused, setFocused] = useState(false)
  const suggestions = useIdentifierSuggestions(slug, targetClass, focused ? value : "")
  const offered = (suggestions.data ?? []).filter((s) => s !== value)
  return (
    <div className="grid gap-1">
      <Input
        id={id}
        value={value}
        readOnly={readOnly}
        aria-describedby={describedBy}
        placeholder={t("recordForm.identifierPlaceholder")}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {offered.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs" aria-label={t("recordForm.identifierSuggestions")}>
          <span className="text-muted-foreground">{t("recordForm.identifierSuggestions")}:</span>
          {offered.map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              variant="outline"
              size="sm"
              className="h-6 font-mono"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChange(suggestion)}
            >
              {suggestion}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

function RecordSelect({
  id,
  value,
  targetClass,
  onChange,
  describedBy,
}: {
  id: string
  value: string | undefined
  targetClass?: string
  onChange: (v: string) => void
  describedBy?: string
}) {
  const { t } = useTranslation()
  const { slug, readOnly } = useFormState()
  const records = useRecords(slug, undefined, 0, targetClass)
  const items = records.data?.items ?? []
  if (!records.isLoading && !items.length)
    return <p className="text-xs text-muted-foreground">{t("recordForm.noRecordsOfClass")}</p>
  return (
    <Select value={value ?? ""} onValueChange={onChange} disabled={readOnly}>
      <SelectTrigger id={id} aria-describedby={describedBy} className="w-72">
        <SelectValue placeholder={t("recordForm.choose")} />
      </SelectTrigger>
      <SelectContent>
        {items.map((record) => (
          <SelectItem key={record.id} value={record.id}>
            {record.label ?? record.id.slice(0, 8)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ReferenceField({
  id,
  path,
  ui,
  describedBy,
}: {
  id: string
  path: Path
  ui: Ui
  describedBy?: string
}) {
  const { t } = useTranslation()
  const { data, set, readOnly } = useFormState()
  const value = getAt(data, path) as Reference | undefined
  const [mode, setMode] = useState<Mode>(modeOf(value))
  const targetClass = ui["ui:targetClass"]
  const text = value && "identifier" in value ? value.identifier : value && "uri" in value ? value.uri : ""
  const uriInvalid = mode === "uri" && text !== "" && !safeHttpUrl(text)
  const change = (next: string) => {
    if (!next) set(path, undefined)
    else set(path, mode === "uri" ? { uri: next } : mode === "ref" ? { ref: next } : { identifier: next })
  }
  return (
    <div className="grid gap-2">
      {!readOnly && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("recordForm.referenceKind")}>
          {MODES.map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={mode === option ? "secondary" : "ghost"}
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option)
                if (option !== modeOf(value)) set(path, undefined)
              }}
            >
              {t(`recordForm.reference.${option}`)}
            </Button>
          ))}
        </div>
      )}
      {mode === "identifier" && (
        <IdentifierInput id={id} value={text} targetClass={targetClass} onChange={change} describedBy={describedBy} />
      )}
      {mode === "uri" && (
        <>
          <Input
            id={id}
            value={text}
            readOnly={readOnly}
            aria-describedby={describedBy}
            placeholder={t("recordForm.uriPlaceholder")}
            aria-invalid={uriInvalid}
            onChange={(e) => change(e.target.value)}
          />
          {uriInvalid && <p className="text-xs text-destructive">{t("recordForm.uriInvalid")}</p>}
        </>
      )}
      {mode === "ref" && (
        <RecordSelect
          id={id}
          value={value && "ref" in value ? value.ref : undefined}
          targetClass={targetClass}
          onChange={change}
          describedBy={describedBy}
        />
      )}
    </div>
  )
}
