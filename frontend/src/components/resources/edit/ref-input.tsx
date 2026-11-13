import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import type { Ref } from "@/lib/resource-form"
import { labelOf, type Tree } from "@/lib/tree"
import { safeHttpUrl } from "@/lib/urls"

const MAX_RESULTS = 8

/** Entries of this project whose label or code contains the query, the edited entry itself left out. */
function search(tree: Tree | undefined, query: string, self: string | null): string[] {
  const needle = query.trim().toLowerCase()
  if (!tree || !needle) return []
  const hits: string[] = []
  for (const [id, node] of tree.nodes) {
    if (id !== self && ((node.label ?? "").toLowerCase().includes(needle) || id.toLowerCase().includes(needle))) hits.push(id)
    if (hits.length === MAX_RESULTS) break
  }
  return hits.sort((a, b) => labelOf(tree, a).localeCompare(labelOf(tree, b)))
}

/** Adds one reference: search among this project's entries, or enter a web address (D3; other vocabularies go in as addresses). */
function RefAdder({ label, tree, self, onAdd }: { label: string; tree?: Tree; self: string | null; onAdd: (ref: Ref) => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const [uri, setUri] = useState("")
  const [invalid, setInvalid] = useState(false)
  const hits = search(tree, query, self)
  const submitUri = (event: FormEvent) => {
    event.preventDefault()
    const safe = safeHttpUrl(uri.trim())
    setInvalid(!safe)
    if (!safe) return
    onAdd({ uri: safe })
    setUri("")
  }
  return (
    <div className="grid gap-2 rounded-md border p-2">
      <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("resources.form.search")}
        aria-label={t("resources.form.searchFor", { label })} />
      {query.trim() && hits.length === 0 && <p className="text-xs text-muted-foreground">{t("resources.form.noMatches")}</p>}
      {hits.length > 0 && (
        <ul className="grid gap-0.5">
          {hits.map((id) => (
            <li key={id}>
              <Button type="button" size="sm" variant="ghost" className="h-auto w-full justify-start whitespace-normal text-left"
                onClick={() => { onAdd({ ref: id }); setQuery("") }}>
                {labelOf(tree!, id)}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-1">
        <Input type="url" value={uri} placeholder={t("picker.uriPlaceholder")} aria-label={t("resources.form.webAddressFor", { label })} aria-invalid={invalid}
          onChange={(e) => { setUri(e.target.value); setInvalid(false) }}
          onKeyDown={(e) => { if (e.key === "Enter") submitUri(e) }} />
        <Button type="button" size="sm" variant="outline" disabled={!uri.trim()} onClick={submitUri}>{t("resources.form.useAddress")}</Button>
      </div>
      {invalid && <p className="text-xs text-destructive">{t("picker.invalidUri")}</p>}
    </div>
  )
}

/** One reference (`broader`, `domain`) or several (`subClassOf`, `exactMatch`): chosen values with remove buttons, then the adder. */
export function RefInput({ label, value, multi, onChange, tree, refs, self }: {
  label: string; value: Ref | Ref[] | null; multi: boolean; onChange: (next: Ref | Ref[] | null) => void
  tree?: Tree; refs: RefHandler; self: string | null
}) {
  const { t } = useTranslation()
  const items = Array.isArray(value) ? value : value ? [value] : []
  const remove = (index: number) => onChange(multi ? items.filter((_, i) => i !== index) : null)
  return (
    <div className="grid gap-2">
      {items.length > 0 && (
        <ul className="grid gap-1">
          {items.map((item, index) => (
            <li key={index} className="flex items-center gap-1">
              <span className="min-w-0 flex-1"><PropertyValue value={item} refs={refs} /></span>
              <Button type="button" size="icon" variant="ghost" aria-label={t("resources.form.remove", { label, n: index + 1 })}
                onClick={() => remove(index)}>
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {(multi || items.length === 0) && (
        <RefAdder label={label} tree={tree} self={self} onAdd={(ref) => onChange(multi ? [...items, ref] : ref)} />
      )}
    </div>
  )
}
