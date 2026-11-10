import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronRightIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import { filterTree, labelOf, type Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"

type NodeProps = {
  tree: Tree
  id: string
  path: string
  expanded: Set<string>
  visible: Set<string> | null
  selected: string | null
  onToggle: (key: string) => void
  onSelect: (id: string) => void
}

function TreeItem({ tree, id, path, expanded, visible, selected, onToggle, onSelect }: NodeProps) {
  const { t } = useTranslation()
  const key = `${path}/${id}`
  const children = (tree.children.get(id) ?? []).filter((child) => !visible || visible.has(child))
  const open = visible ? true : expanded.has(key)
  const deprecated = tree.nodes.get(id)?.status === "deprecated"
  return (
    <li role="treeitem" aria-expanded={children.length ? open : undefined} aria-selected={selected === id}>
      <div className="flex items-center gap-1">
        {children.length > 0 ? (
          <button type="button" onClick={() => onToggle(key)} aria-label={open ? t("resources.collapse") : t("resources.expand")}
            className="rounded p-0.5 hover:bg-muted">
            <ChevronRightIcon className={cn("size-4 transition-transform", open && "rotate-90")} />
          </button>
        ) : <span className="w-5" />}
        <button type="button" onClick={() => onSelect(id)}
          className={cn("rounded px-1 text-left text-sm hover:bg-muted", selected === id && "bg-muted font-medium", deprecated && "line-through text-muted-foreground")}>
          {labelOf(tree, id)}
        </button>
        {deprecated && <span className="sr-only">{t("resources.deprecated")}</span>}
      </div>
      {open && children.length > 0 && (
        <ul role="group" className="ml-4">
          {children.map((child) => <TreeItem key={child} {...{ tree, expanded, visible, selected, onToggle, onSelect }} id={child} path={key} />)}
        </ul>
      )}
    </li>
  )
}

/** A collapsed hierarchy; children are rendered only when their parent is expanded. Search shows matches with their path. */
export function ResourceTree({ tree, selected, onSelect, label }: { tree: Tree; selected: string | null; onSelect: (id: string) => void; label: string }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState("")
  const filter = useMemo(() => (query.trim().length >= 2 ? filterTree(tree, query) : null), [tree, query])
  const roots = tree.roots.filter((id) => !filter || filter.visible.has(id))
  const toggle = (key: string) => setExpanded((current) => {
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })
  return (
    <div className="grid gap-2">
      <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("resources.filterTree")}
        aria-label={t("resources.filterTree")} className="max-w-sm" />
      {filter && <p className="text-xs text-muted-foreground">{t("resources.matches", { count: filter.matches.size })}</p>}
      {roots.length === 0 ? <p className="text-sm text-muted-foreground">{t("resources.empty")}</p> : (
        <ul role="tree" aria-label={label}>
          {roots.map((id) => (
            <TreeItem key={id} tree={tree} id={id} path="" expanded={expanded} visible={filter?.visible ?? null}
              selected={selected} onToggle={toggle} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </div>
  )
}
