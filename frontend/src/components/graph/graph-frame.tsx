import { Fragment, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ListIcon } from "lucide-react"
import { FocusBar, type FocusControls } from "@/components/graph/focus-bar"
import { Button } from "@/components/ui/button"
import { usePanelOpen, useSidebarHold } from "@/hooks/use-graph-panel"

/** A graph's side panel (WP-235): `view` names the graph for the remembered open state, `render` draws it around the search. */
export type PanelSlot = { view: string; render: (search: ReactNode) => ReactNode }

type Props = {
  focus: FocusControls
  /** The search above the graph (local over the nodes, or a server search); in the panel while it is open. */
  search: ReactNode
  /** Shown while the cap leaves nodes out; null when nothing was left out. */
  truncated: ReactNode | null
  /** Changes with every focus and depth: the canvas remounts on it, so it fits the new part and forgets dragged places. */
  canvasKey: string
  /** The side panel, opened with "List" in the toolbar; without it the frame has no button and no panel. */
  panel?: PanelSlot
  children: ReactNode
}

/** What every graph view shares (WP-178, WP-231): the focus bar, the search, the note on left-out nodes and the canvas below; with
 * a `panel`, the "List" button and the side panel next to the canvas (WP-235), which closes the app sidebar while open (D2). */
export function GraphFrame({ focus, search, truncated, canvasKey, panel, children }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = usePanelOpen(panel?.view ?? "")
  const shown = panel !== undefined && open
  useSidebarHold(shown)
  const canvas = <Fragment key={`${canvasKey}:${shown}`}>{children}</Fragment>
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FocusBar focus={focus} />
        <div className="ml-auto flex items-center gap-2">
          {!shown && search}
          {panel && (
            <Button type="button" variant="outline" size="sm" aria-pressed={shown} onClick={() => setOpen(!shown)}>
              <ListIcon />
              {t("graph.list")}
            </Button>
          )}
        </div>
      </div>
      {truncated !== null && (
        <p className="text-sm text-muted-foreground" role="status">
          {truncated}
        </p>
      )}
      {panel ? (
        <div className="relative flex gap-2">
          {shown && panel.render(search)}
          <div className="grid min-w-0 flex-1 gap-2">{canvas}</div>
        </div>
      ) : (
        canvas
      )}
    </div>
  )
}
