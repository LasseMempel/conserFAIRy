import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { searchBuiltOn, useTakeElements, type BuiltOn, type BuiltOnElement, type ElementKind } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"
import { pickLang } from "@/lib/lang"

type Props = {
  slug: string
  kind: ElementKind
  builtOn: BuiltOn
  taken: (uri: string) => boolean
  /** The chosen element is in this data model (taken now or before): open it. */
  onFound: (uri: string) => void
  /** Nothing fits: write an own class or property. */
  onOwn: () => void
}

/**
 * Find before create (D2): "New class" / "New property" in a data model that builds on others first searches those, so nobody
 * creates an own "Object" next to an existing one; "Create my own" is offered once something was searched for.
 */
export function FindBeforeCreate({ slug, kind, builtOn, taken, onFound, onOwn }: Props) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState("")
  const take = useTakeElements(slug)
  const hits = query.trim() ? searchBuiltOn(builtOn.elements, query, kind, i18n.language, 20) : []
  const text = (map: Record<string, string>) => pickLang(map, i18n.language)?.text
  const choose = (element: BuiltOnElement) => {
    if (taken(element.uri)) return onFound(element.uri)
    take.mutate({ source: element.from.project, uris: [element.uri] }, { onSuccess: () => onFound(element.uri) })
  }
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t(`buildsOn.find.hint.${kind}`)}</p>
      <Input
        type="search"
        autoFocus
        value={query}
        maxLength={200}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t("buildsOn.find.search")}
        placeholder={t("buildsOn.find.search")}
      />
      {hits.length > 0 && (
        <ul className="grid gap-1" aria-label={t("buildsOn.find.hits")}>
          {hits.map((element) => (
            <li key={element.uri}>
              <button
                type="button"
                disabled={take.isPending}
                onClick={() => choose(element)}
                className="grid w-full gap-0.5 rounded-md border p-2 text-left hover:bg-accent disabled:opacity-50"
              >
                <span className="font-medium">{text(element.label) ?? element.uri}</span>
                <span className="text-xs text-muted-foreground">
                  {taken(element.uri)
                    ? t("buildsOn.taken")
                    : t("buildsOn.find.from", { title: text(element.from.title) ?? element.from.project })}
                </span>
                {text(element.definition) && (
                  <span className="line-clamp-2 text-xs text-muted-foreground">{text(element.definition)}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && !hits.length && <p className="text-sm text-muted-foreground">{t("buildsOn.noMatches")}</p>}
      {take.error && <ProblemAlert problem={toProblem(take.error)} />}
      {query.trim() && (
        <Button variant="outline" className="justify-self-start" onClick={onOwn}>
          {t("buildsOn.find.own")}
        </Button>
      )}
    </div>
  )
}
