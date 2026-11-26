import { Fragment, type ReactNode } from "react"
import { FocusBar, type FocusControls } from "@/components/graph/focus-bar"

type Props = {
  focus: FocusControls
  /** The search above the graph (local over the nodes, or a server search). */
  search: ReactNode
  /** Shown while the cap leaves nodes out; null when nothing was left out. */
  truncated: ReactNode | null
  /** Changes with every focus and depth: the canvas remounts on it, so it fits the new part and forgets dragged places. */
  canvasKey: string
  children: ReactNode
}

/** What every graph view shares (WP-178, WP-231): the focus bar, the search, the note on left-out nodes and the canvas below. */
export function GraphFrame({ focus, search, truncated, canvasKey, children }: Props) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FocusBar focus={focus} />
        <div className="ml-auto">{search}</div>
      </div>
      {truncated !== null && (
        <p className="text-sm text-muted-foreground" role="status">
          {truncated}
        </p>
      )}
      <Fragment key={canvasKey}>{children}</Fragment>
    </div>
  )
}
