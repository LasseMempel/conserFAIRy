import { useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { XIcon } from "lucide-react"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import type { BuiltOnElement, ReuseSearch } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"
import type { Ref } from "@/lib/resource-form"
import { isAbsoluteId } from "@/lib/resources"
import { labelOf, searchTree, type Tree } from "@/lib/tree"
import { safeHttpUrl } from "@/lib/urls"

/** The field a reference is searched for and the built-on releases to search too (WP-119 D2). */
type Reuse = { field: string; search: ReuseSearch }

/** Hits from the ontologies this one builds on that are not taken yet: picking one takes it in first, then adds it. */
function BuiltOnHits({ reuse, query, onAdd }: { reuse: Reuse; query: string; onAdd: (ref: Ref) => void }) {
  const { t, i18n } = useTranslation()
  const [taking, setTaking] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const hits = reuse.search.search(reuse.field, query)
  const pick = (element: BuiltOnElement) => {
    setTaking(true)
    setError(null)
    reuse.search
      .take(element)
      .then(() => onAdd({ ref: element.uri }), setError)
      .finally(() => setTaking(false))
  }
  if (!hits.length && !error) return null
  return (
    <ul className="grid gap-0.5" aria-label={t("buildsOn.find.hits")}>
      {hits.map((element) => (
        <li key={element.uri}>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={taking}
            onClick={() => pick(element)}
            className="h-auto w-full justify-start text-left whitespace-normal"
          >
            {pickLang(element.label, i18n.language)?.text ?? element.uri}{" "}
            <span className="text-xs text-muted-foreground">
              {t("buildsOn.find.from", {
                title: pickLang(element.from.title, i18n.language)?.text ?? element.from.project,
              })}
            </span>
          </Button>
        </li>
      ))}
      {error !== null && (
        <li>
          <ProblemAlert problem={toProblem(error)} />
        </li>
      )}
    </ul>
  )
}

/** Adds one reference: search among this project's entries (and the built-on releases), or enter a web address (D3; other
 * vocabularies go in as addresses). */
function RefAdder({
  label,
  tree,
  self,
  reuse,
  onAdd,
}: {
  label: string
  tree?: Tree
  self: string | null
  reuse?: Reuse
  onAdd: (ref: Ref) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const [uri, setUri] = useState("")
  const [invalid, setInvalid] = useState(false)
  const hits = searchTree(tree, query, new Set(self ? [self] : []))
  const nothing = Boolean(query.trim()) && hits.length === 0 && !reuse?.search.search(reuse.field, query).length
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
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("resources.form.search")}
        aria-label={t("resources.form.searchFor", { label })}
      />
      {reuse && (
        <BuiltOnHits
          reuse={reuse}
          query={query}
          onAdd={(ref) => {
            onAdd(ref)
            setQuery("")
          }}
        />
      )}
      {nothing && <p className="text-xs text-muted-foreground">{t("resources.form.noMatches")}</p>}
      {hits.length > 0 && (
        <ul className="grid gap-0.5">
          {hits.map((id) => (
            <li key={id}>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-auto w-full justify-start text-left whitespace-normal"
                onClick={() => {
                  onAdd({ ref: id })
                  setQuery("")
                }}
              >
                {labelOf(tree!, id)}{" "}
                {!isAbsoluteId(id) && <span className="font-mono text-xs text-muted-foreground">{id}</span>}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-1">
        <Input
          type="url"
          value={uri}
          placeholder={t("picker.uriPlaceholder")}
          aria-label={t("resources.form.webAddressFor", { label })}
          aria-invalid={invalid}
          onChange={(e) => {
            setUri(e.target.value)
            setInvalid(false)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") submitUri(e)
          }}
        />
        <Button type="button" size="sm" variant="outline" disabled={!uri.trim()} onClick={submitUri}>
          {t("resources.form.useAddress")}
        </Button>
      </div>
      {invalid && <p className="text-xs text-destructive">{t("picker.invalidUri")}</p>}
    </div>
  )
}

/** One reference (`broader`) or several (`subClassOf`, `domain`, `exactMatch`): chosen values with remove buttons, then the adder. */
export function RefInput({
  label,
  value,
  multi,
  onChange,
  tree,
  refs,
  self,
  reuse,
}: {
  label: string
  value: Ref | Ref[] | null
  multi: boolean
  onChange: (next: Ref | Ref[] | null) => void
  tree?: Tree
  refs: RefHandler
  self: string | null
  reuse?: Reuse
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
              <span className="min-w-0 flex-1">
                <PropertyValue value={item} refs={refs} />
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={t("resources.form.remove", { label, n: index + 1 })}
                onClick={() => remove(index)}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {(multi || items.length === 0) && (
        <RefAdder
          label={label}
          tree={tree}
          self={self}
          reuse={reuse}
          onAdd={(ref) => onChange(multi ? [...items, ref] : ref)}
        />
      )}
    </div>
  )
}
