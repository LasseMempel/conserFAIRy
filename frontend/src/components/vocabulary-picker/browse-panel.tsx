import { useState } from "react"
import { useQueries, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ChevronRightIcon } from "lucide-react"
import { conceptChildrenOptions, getConceptOptions, sourceRootsOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ConceptRefOut } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { LangText } from "@/components/values/lang-text"
import { refLabel, selectable } from "@/components/vocabulary-picker/concept-label"
import type { UsableBinding } from "@/components/vocabulary-picker/use-binding-sources"
import { cn } from "@/lib/utils"

type NodeProps = { item: UsableBinding; concept: ConceptRefOut; lang: string; onPick: (ref: ConceptRefOut) => void }

function BrowseNode({ item, concept, lang, onPick }: NodeProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const children = useQuery({
    ...conceptChildrenOptions({ path: { source_id: item.source.id }, query: { uri: concept.uri, lang } }),
    enabled: open,
  })
  const pickable = selectable(concept, item.binding.select)
  return (
    <li role="treeitem" aria-expanded={concept.has_children ? open : undefined}>
      <div className="flex items-center gap-1">
        {concept.has_children ? (
          <button
            type="button"
            className="rounded p-0.5 hover:bg-muted"
            onClick={() => setOpen(!open)}
            aria-label={open ? t("resources.collapse") : t("resources.expand")}
          >
            <ChevronRightIcon className={cn("size-4 transition-transform", open && "rotate-90")} />
          </button>
        ) : (
          <span className="w-5" />
        )}
        <button
          type="button"
          disabled={!pickable}
          onClick={() => onPick(concept)}
          className="rounded px-1 text-left text-sm hover:bg-muted disabled:cursor-default disabled:text-muted-foreground disabled:hover:bg-transparent"
        >
          {refLabel(concept, lang)}
        </button>
      </div>
      {open && children.isLoading && <Spinner aria-label={t("common.loading")} className="ml-6" />}
      {open && children.data && (
        <ul role="group" className="ml-4">
          {children.data.map((child) => (
            <BrowseNode key={child.uri} item={item} concept={child} lang={lang} onPick={onPick} />
          ))}
        </ul>
      )}
    </li>
  )
}

/** Start nodes: the binding's roots (branch restriction), or the source's top concepts when the binding has none. */
function useStartNodes(item: UsableBinding, lang: string) {
  const roots = item.binding.roots ?? []
  const branch = useQueries({
    queries: roots.map((uri) => getConceptOptions({ path: { source_id: item.source.id }, query: { uri } })),
  })
  const top = useQuery({
    ...sourceRootsOptions({ path: { source_id: item.source.id }, query: { lang } }),
    enabled: roots.length === 0,
  })
  if (roots.length === 0) return { nodes: top.data, isLoading: top.isLoading }
  return { nodes: branch.flatMap((r) => (r.data ? [r.data] : [])), isLoading: branch.some((r) => r.isLoading) }
}

function SourceTree({
  item,
  lang,
  onPick,
}: {
  item: UsableBinding
  lang: string
  onPick: (ref: ConceptRefOut) => void
}) {
  const { t } = useTranslation()
  const start = useStartNodes(item, lang)
  if (start.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (!start.nodes?.length) return <p className="text-xs text-muted-foreground">{t("picker.noResults")}</p>
  return (
    <ul role="tree" aria-label={t("picker.browse")} className="max-h-72 overflow-y-auto">
      {start.nodes.map((concept) => (
        <BrowseNode key={concept.uri} item={item} concept={concept} lang={lang} onPick={onPick} />
      ))}
    </ul>
  )
}

/** Lazy tree per usable binding; with several bindings a switch chooses the source. */
export function BrowsePanel({ bindings, onPick }: { bindings: UsableBinding[]; onPick: (ref: ConceptRefOut) => void }) {
  const { i18n, t } = useTranslation()
  const lang = i18n.language.split("-")[0]
  const [index, setIndex] = useState(0)
  const item = bindings[Math.min(index, bindings.length - 1)]
  if (!item) return null
  return (
    <div className="grid gap-2 p-2">
      {bindings.length > 1 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("picker.source")}>
          {bindings.map((b, i) => (
            <Button
              key={`${b.source.id}-${i}`}
              size="sm"
              variant={i === index ? "secondary" : "ghost"}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              <LangText value={b.source.title} />
            </Button>
          ))}
        </div>
      )}
      <SourceTree key={`${item.source.id}-${index}`} item={item} lang={lang} onPick={onPick} />
    </div>
  )
}
