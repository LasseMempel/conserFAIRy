import { useMemo, useState, type DragEvent, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChevronRightIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import type { OnMove } from "@/lib/move"
import { ancestorsOf, descendantsOf, filterTree, labelOf, type Tree } from "@/lib/tree"
import { cn } from "@/lib/utils"

/** Drag and drop with the browser's own events (D1); the entry being dragged and the targets it may not be dropped on. */
type Drag = {
  canMove?: (id: string) => boolean
  dragging: { id: string; from: string | null; invalid: Set<string> } | null
  over: string | null
  start: (id: string, from: string | null) => void
  enter: (target: string | null, event: DragEvent) => void
  drop: (target: string | null, event: DragEvent) => void
  end: () => void
}

type NodeProps = {
  tree: Tree
  id: string
  parent: string | null
  path: string
  expanded: Set<string>
  visible: Set<string> | null
  selected: string | null
  onToggle: (key: string) => void
  onSelect: (id: string) => void
  drag: Drag
  note?: (id: string) => ReactNode
}

const TOP = "\u0000top"

function TreeItem({ tree, id, parent, path, expanded, visible, selected, onToggle, onSelect, drag, note }: NodeProps) {
  const { t } = useTranslation()
  const key = `${path}/${id}`
  const children = (tree.children.get(id) ?? []).filter((child) => !visible || visible.has(child))
  const open = visible ? true : expanded.has(key)
  const deprecated = tree.nodes.get(id)?.status === "deprecated"
  const draggable = Boolean(drag.canMove?.(id))
  return (
    <li role="treeitem" aria-expanded={children.length ? open : undefined} aria-selected={selected === id}>
      <div className="flex items-center gap-1">
        {children.length > 0 ? (
          <button
            type="button"
            onClick={() => onToggle(key)}
            aria-label={open ? t("resources.collapse") : t("resources.expand")}
            className="rounded p-0.5 hover:bg-muted"
          >
            <ChevronRightIcon className={cn("size-4 transition-transform", open && "rotate-90")} />
          </button>
        ) : (
          <span className="w-5" />
        )}
        <button
          type="button"
          onClick={() => onSelect(id)}
          draggable={draggable || undefined}
          onDragStart={
            draggable
              ? (event) => {
                  event.dataTransfer?.setData("text/plain", id)
                  drag.start(id, parent)
                }
              : undefined
          }
          onDragEnd={draggable ? drag.end : undefined}
          onDragOver={(event) => drag.enter(id, event)}
          onDrop={(event) => drag.drop(id, event)}
          className={cn(
            "rounded px-1 text-left text-sm hover:bg-muted",
            selected === id && "bg-muted font-medium",
            deprecated && "text-muted-foreground line-through",
            draggable && "cursor-grab",
            drag.over === id && "ring-2 ring-ring"
          )}
        >
          {labelOf(tree, id)}
        </button>
        {deprecated && <span className="sr-only">{t("resources.deprecated")}</span>}
        {note?.(id)}
      </div>
      {open && children.length > 0 && (
        <ul role="group" className="ml-4">
          {children.map((child) => (
            <TreeItem
              key={child}
              {...{ tree, expanded, visible, selected, onToggle, onSelect, drag, note }}
              id={child}
              parent={id}
              path={key}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

/** Drag state of one tree: which drops are offered (not onto itself, its descendants or the parent it came from). */
function useDrag(tree: Tree, onMove?: OnMove, canMove?: (id: string) => boolean): Drag {
  const [dragging, setDragging] = useState<Drag["dragging"]>(null)
  const [over, setOver] = useState<string | null>(null)
  const allowed = (target: string | null) =>
    Boolean(dragging) &&
    (target === null ? dragging!.from !== null : target !== dragging!.from && !dragging!.invalid.has(target))
  const end = () => {
    setDragging(null)
    setOver(null)
  }
  return {
    canMove: onMove ? (canMove ?? (() => true)) : undefined,
    dragging,
    over,
    end,
    start: (id, from) => setDragging({ id, from, invalid: new Set([id, ...descendantsOf(tree, id)]) }),
    enter: (target, event) => {
      if (!allowed(target)) return
      event.preventDefault()
      setOver(target ?? TOP)
    },
    drop: (target, event) => {
      if (!allowed(target) || !dragging) return
      event.preventDefault()
      onMove?.(dragging.id, dragging.from, target)
      end()
    },
  }
}

type Props = {
  tree: Tree
  selected: string | null
  onSelect: (id: string) => void
  label: string
  /** When set, entries can be dragged onto another entry or the top-level zone (editors only). */
  onMove?: OnMove
  /** Which entries may be dragged (e.g. not imported ones, not one with unsaved changes). */
  canMove?: (id: string) => boolean
  /** Shown after an entry's name (e.g. where a top-level entry's parent lies, WP-159). */
  note?: (id: string) => ReactNode
  /** An entry whose path is open when the tree is first shown (remount the tree with a new `key` to show another). */
  reveal?: string | null
}

/** The expand keys of the path down to `id` (its ancestors along the first parent), as `TreeItem` builds them. */
function pathKeys(tree: Tree, id: string | null | undefined): Set<string> {
  const chain = id ? ancestorsOf(tree, id) : []
  return new Set(chain.map((_, index) => `/${chain.slice(0, index + 1).join("/")}`))
}

/** A collapsed hierarchy; children are rendered only when their parent is expanded. Search shows matches with their path. */
export function ResourceTree({ tree, selected, onSelect, label, onMove, canMove, note, reveal }: Props) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState<Set<string>>(() => pathKeys(tree, reveal))
  const [query, setQuery] = useState("")
  const drag = useDrag(tree, onMove, canMove)
  const filter = useMemo(() => (query.trim().length >= 2 ? filterTree(tree, query) : null), [tree, query])
  const roots = tree.roots.filter((id) => !filter || filter.visible.has(id))
  const toggle = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  return (
    <div className="grid gap-2">
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("resources.filterTree")}
        aria-label={t("resources.filterTree")}
        className="max-w-sm"
      />
      {filter && (
        <p className="text-xs text-muted-foreground">{t("resources.matches", { count: filter.matches.size })}</p>
      )}
      {drag.dragging && drag.dragging.from !== null && (
        <div
          onDragOver={(event) => drag.enter(null, event)}
          onDrop={(event) => drag.drop(null, event)}
          className={cn(
            "rounded-md border border-dashed p-2 text-sm text-muted-foreground",
            drag.over === TOP && "ring-2 ring-ring"
          )}
        >
          {t("resources.move.topZone")}
        </div>
      )}
      {roots.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("resources.empty")}</p>
      ) : (
        <ul role="tree" aria-label={label}>
          {roots.map((id) => (
            <TreeItem
              key={id}
              tree={tree}
              id={id}
              parent={null}
              path=""
              expanded={expanded}
              visible={filter?.visible ?? null}
              selected={selected}
              onToggle={toggle}
              onSelect={onSelect}
              drag={drag}
              note={note}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
