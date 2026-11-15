import { useState } from "react"
import { useTranslation } from "react-i18next"
import { XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { BrowsePanel } from "@/components/vocabulary-picker/browse-panel"
import { toValue } from "@/components/vocabulary-picker/concept-label"
import { FreeTextPanel } from "@/components/vocabulary-picker/free-text-panel"
import { ManualUriPanel } from "@/components/vocabulary-picker/manual-uri-panel"
import { SearchPanel } from "@/components/vocabulary-picker/search-panel"
import type { Binding, ConceptValue } from "@/components/vocabulary-picker/types"
import { isUsable, useBindingSources } from "@/components/vocabulary-picker/use-binding-sources"
import { ValueDisplay } from "@/components/vocabulary-picker/value-display"

type Mode = "search" | "browse" | "uri" | "text"

export type VocabularyPickerProps = {
  id: string
  value?: ConceptValue
  onChange: (value?: ConceptValue) => void
  bindings: Binding[]
  disabled?: boolean
}

/**
 * A concept field (ADR-0008, ADR-0021): search and browse the bound sources (branch restriction, leaf rule), enter a URI
 * (if any binding allows it) or free text. Without a usable source, manual URI and free text still work.
 */
export function VocabularyPicker({ id, value, onChange, bindings, disabled }: VocabularyPickerProps) {
  const { t } = useTranslation()
  const { resolved } = useBindingSources(bindings)
  const usable = resolved.filter(isUsable)
  const missing = resolved.filter((r) => !r.source)
  const allowManual = bindings.length === 0 || bindings.some((b) => b.allow_manual !== false)
  const modes: Mode[] = [
    ...(usable.length ? (["search", "browse"] as const) : []),
    ...(allowManual ? (["uri"] as const) : []),
    "text",
  ]
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>("search")
  const current = modes.includes(mode) ? mode : modes[0]
  const pick = (next: ConceptValue) => {
    onChange(next)
    setOpen(false)
  }
  return (
    <div className="grid gap-1">
      {value && <ValueDisplay value={value} source={usable[0]?.source} />}
      {missing.map(({ binding }) => (
        <p key={binding.scheme} className="text-xs text-muted-foreground">
          {t("picker.sourceUnavailable", { scheme: binding.scheme })}
        </p>
      ))}
      <div className="flex items-center gap-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button id={id} type="button" variant="outline" size="sm" disabled={disabled}>
              {value ? t("picker.change") : t("picker.choose")}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-96 p-0" align="start">
            <div className="flex flex-wrap gap-1 border-b p-1" role="group" aria-label={t("picker.mode")}>
              {modes.map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant={m === current ? "secondary" : "ghost"}
                  aria-pressed={m === current}
                  onClick={() => setMode(m)}
                >
                  {t(`picker.modes.${m}`)}
                </Button>
              ))}
            </div>
            {current === "search" && <SearchPanel bindings={usable} onPick={(ref) => pick(toValue(ref))} />}
            {current === "browse" && <BrowsePanel bindings={usable} onPick={(ref) => pick(toValue(ref))} />}
            {current === "uri" && <ManualUriPanel bindings={usable} onPick={pick} />}
            {current === "text" && <FreeTextPanel onPick={pick} />}
          </PopoverContent>
        </Popover>
        {value && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => onChange(undefined)}
            aria-label={t("picker.clear")}
          >
            <XIcon />
          </Button>
        )}
      </div>
    </div>
  )
}
