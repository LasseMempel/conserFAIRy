import { Fragment, type ComponentType, type ReactNode } from "react"
import { EllipsisIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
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

type ItemParts = {
  Item: ComponentType<{
    onSelect: () => void
    variant: "default" | "destructive"
    disabled?: boolean
    children: ReactNode
  }>
  Separator: ComponentType
}

/** The items of either menu kind, with a line where the group changes. */
function Items({ actions, parts: { Item, Separator } }: { actions: MenuAction[]; parts: ItemParts }) {
  return actions.map((action, i) => (
    <Fragment key={action.id}>
      {i > 0 && action.group !== actions[i - 1].group && <Separator />}
      <Item onSelect={action.run} variant={action.destructive ? "destructive" : "default"} disabled={action.disabled}>
        {action.label}
      </Item>
    </Fragment>
  ))
}

const DROPDOWN: ItemParts = { Item: DropdownMenuItem, Separator: DropdownMenuSeparator }
const CONTEXT: ItemParts = { Item: ContextMenuItem, Separator: ContextMenuSeparator }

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
        <Items actions={actions} parts={DROPDOWN} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The same actions on right-click and on a long press (touch) of `children`; without actions only the children. */
export function ActionContextMenu({ actions, children }: { actions: MenuAction[]; children: ReactNode }) {
  if (!actions.length) return children
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <Items actions={actions} parts={CONTEXT} />
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** A menu opened at a point of the screen (an edge of the graph has no element of its own to open it from). */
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
        <Items actions={actions} parts={DROPDOWN} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
