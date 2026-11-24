import { Fragment } from "react"
import { EllipsisIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

/** One thing that can be done with an entry (`useEntryActions`): `group` puts a line between kinds of actions in a menu; `disabled`
 * keeps it visible but unusable (e.g. while the entry's form has unsaved changes). */
export type MenuAction = {
  id: string
  label: string
  run: () => void
  group?: string
  destructive?: boolean
  disabled?: boolean
}

/** The items of a menu, with a line where the group changes. */
function Items({ actions }: { actions: MenuAction[] }) {
  return actions.map((action, i) => (
    <Fragment key={action.id}>
      {i > 0 && action.group !== actions[i - 1].group && <DropdownMenuSeparator />}
      <DropdownMenuItem
        onSelect={action.run}
        variant={action.destructive ? "destructive" : "default"}
        disabled={action.disabled}
      >
        {action.label}
      </DropdownMenuItem>
    </Fragment>
  ))
}

/** The actions behind a "⋯" button (keyboard: Enter or Space opens, arrows move, Escape closes). Nothing without actions. */
export function ActionMenu({
  actions,
  label,
  size = "icon-xs",
  className,
}: {
  actions: MenuAction[]
  label: string
  size?: "icon-xs" | "icon-sm"
  className?: string
}) {
  if (!actions.length) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size={size} variant="ghost" aria-label={label} title={label} className={cn("nodrag", className)}>
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <Items actions={actions} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A menu opened at a point of the screen: a node's on right-click or long press, an edge's on click (one menu for the whole graph,
 * not one per node). */
export function PointMenu({
  at,
  actions,
  label,
  onClose,
}: {
  at: { x: number; y: number }
  actions: MenuAction[]
  label: string
  onClose: () => void
}) {
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: at.x, top: at.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" aria-label={label} aria-labelledby={undefined}>
        <Items actions={actions} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
