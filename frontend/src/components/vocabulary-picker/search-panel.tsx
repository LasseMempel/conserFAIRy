import { useState } from "react"
import { useQueries } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { searchConceptsOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ConceptRefOut } from "@/api/app/types.gen"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Spinner } from "@/components/ui/spinner"
import { LangText } from "@/components/values/lang-text"
import { refLabel, selectable } from "@/components/vocabulary-picker/concept-label"
import { MIN_QUERY, SEARCH_DELAY_MS } from "@/components/vocabulary-picker/picker-config"
import type { UsableBinding } from "@/components/vocabulary-picker/use-binding-sources"
import { useDebouncedValue } from "@/hooks/use-debounced-value"

const LIMIT = 20

/** Debounced label search over every usable binding, restricted to its scheme and roots; results grouped by source. */
export function SearchPanel({ bindings, onPick }: { bindings: UsableBinding[]; onPick: (ref: ConceptRefOut) => void }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.split("-")[0]
  const [query, setQuery] = useState("")
  const q = useDebouncedValue(query.trim(), SEARCH_DELAY_MS)
  const active = q.length >= MIN_QUERY
  const results = useQueries({
    queries: bindings.map(({ binding, source }) => ({
      ...searchConceptsOptions({
        path: { source_id: source.id },
        query: {
          q,
          scheme: binding.scheme,
          roots: binding.roots?.length ? binding.roots : undefined,
          lang,
          limit: LIMIT,
        },
      }),
      enabled: active,
    })),
  })
  const loading = active && results.some((r) => r.isLoading)
  return (
    <Command shouldFilter={false}>
      <CommandInput value={query} onValueChange={setQuery} placeholder={t("picker.searchPlaceholder")} />
      <CommandList>
        {!active && <p className="p-3 text-xs text-muted-foreground">{t("picker.minChars", { count: MIN_QUERY })}</p>}
        {loading && (
          <div className="p-3">
            <Spinner aria-label={t("common.loading")} />
          </div>
        )}
        {active && !loading && <CommandEmpty>{t("picker.noResults")}</CommandEmpty>}
        {active &&
          bindings.map(({ binding, source }, index) => {
            const refs = results[index]?.data ?? []
            if (refs.length === 0) return null
            return (
              <CommandGroup key={`${source.id}-${binding.scheme}-${index}`} heading={<LangText value={source.title} />}>
                {refs.map((ref) => (
                  <CommandItem
                    key={ref.uri}
                    value={ref.uri}
                    disabled={!selectable(ref, binding.select)}
                    onSelect={() => onPick(ref)}
                  >
                    <span className="truncate">{refLabel(ref, lang)}</span>
                    {ref.notation && (
                      <span className="ml-auto font-mono text-xs text-muted-foreground">{ref.notation}</span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )
          })}
      </CommandList>
    </Command>
  )
}
