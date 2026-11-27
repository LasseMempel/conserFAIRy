import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChevronRightIcon, EyeIcon, EyeOffIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Spinner } from "@/components/ui/spinner"
import type { FocusNode } from "@/lib/graph-focus"

/** At most this many items of a group at first; "show more" adds as many again. */
export const PANEL_PAGE = 20

/** One group of the panel ("Sites (3)"): `items` none while not loaded yet, `onOpen` runs when it is opened (to load them);
 * `onToggleHidden` (with `hidden`) adds an eye toggle that hides the group's nodes in the graph. */
export type PanelGroup = {
  id: string
  label: string
  count?: number
  items?: FocusNode[]
  onOpen?: () => void
  hidden?: boolean
  onToggleHidden?: () => void
}

type Props = {
  /** The graph's search, moved here while the panel is open. */
  search: ReactNode
  groups: PanelGroup[]
  /** The selected node: its item is marked. */
  selected: string | null
  onPick: (id: string) => void
  /** More switches below the search (what the graph shows). */
  children?: ReactNode
}

/** The side panel of a graph (WP-235): the search on top, below it everything that can be selected, grouped and collapsed; a click
 * selects it in the graph. Below `md` it lies over the canvas. */
export function GraphPanel({ search, groups, selected, onPick, children }: Props) {
  const { t } = useTranslation()
  return (
    <aside
      aria-label={t("graph.panel")}
      className="absolute inset-y-0 left-0 z-10 grid w-64 shrink-0 content-start gap-2 overflow-y-auto rounded-md border bg-background p-2 shadow-md md:static md:max-h-[32rem] md:shadow-none"
    >
      {search}
      {children}
      <ul className="grid gap-1">
        {groups.map((group) => (
          <li key={group.id}>
            <GroupView group={group} selected={selected} onPick={onPick} />
          </li>
        ))}
      </ul>
    </aside>
  )
}

function GroupView({
  group,
  selected,
  onPick,
}: {
  group: PanelGroup
  selected: string | null
  onPick: Props["onPick"]
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PANEL_PAGE)
  const toggle = (next: boolean) => {
    if (next) group.onOpen?.()
    setOpen(next)
  }
  const title = group.count === undefined ? group.label : t("graph.group", { label: group.label, count: group.count })
  return (
    <Collapsible open={open} onOpenChange={toggle}>
      <div className="flex items-center gap-1">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="min-w-0 flex-1 justify-start">
            <ChevronRightIcon className={open ? "rotate-90" : undefined} />
            <span className="truncate">{title}</span>
          </Button>
        </CollapsibleTrigger>
        {group.onToggleHidden && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-pressed={Boolean(group.hidden)}
            aria-label={t("graph.hideGroup", { label: group.label })}
            onClick={group.onToggleHidden}
          >
            {group.hidden ? <EyeOffIcon /> : <EyeIcon />}
          </Button>
        )}
      </div>
      <CollapsibleContent className="grid gap-0.5 pl-6">
        {!group.items && <Spinner aria-label={t("common.loading")} />}
        {group.items?.slice(0, limit).map((item) => (
          <Button
            key={item.id}
            type="button"
            variant={item.id === selected ? "secondary" : "ghost"}
            size="xs"
            className="justify-start"
            aria-current={item.id === selected || undefined}
            onClick={() => onPick(item.id)}
          >
            <span className="truncate">{item.label}</span>
          </Button>
        ))}
        {group.items && group.items.length > limit && (
          <Button
            type="button"
            variant="link"
            size="xs"
            className="justify-start"
            onClick={() => setLimit(limit + PANEL_PAGE)}
          >
            {t("graph.showMore", { count: group.items.length - limit })}
          </Button>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
