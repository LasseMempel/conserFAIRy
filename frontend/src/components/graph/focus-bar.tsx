import { Fragment } from "react"
import { useTranslation } from "react-i18next"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { ALL_STEPS, type Depth } from "@/hooks/use-graph-focus"
import type { FocusNode } from "@/lib/graph-focus"

const DEPTHS: Depth[] = [1, 2, 3, ALL_STEPS]

/** What the focus bar reads and moves (`useGraphFocus`, or a graph fetched per focus); `showAll` only where the whole graph can be
 * shown, `showAllLabel` its button text (default "Show the whole graph"). */
export type FocusControls = {
  current: string | null
  trail: FocusNode[]
  depth: Depth
  setDepth: (depth: Depth) => void
  focus: (id: string) => void
  showAll?: () => void
  showAllLabel?: string
}

/** While a node is focused: the earlier focuses (each leads back), how many steps around it are shown, and "show all". */
export function FocusBar({ focus }: { focus: FocusControls }) {
  const { t } = useTranslation()
  if (!focus.current) return null
  const last = focus.trail.length - 1
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Breadcrumb aria-label={t("graph.trail")}>
        <BreadcrumbList>
          {focus.trail.map((node, index) => (
            <Fragment key={node.id}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {index === last ? (
                  <BreadcrumbPage>{node.label}</BreadcrumbPage>
                ) : (
                  <button type="button" className="hover:text-foreground" onClick={() => focus.focus(node.id)}>
                    {node.label}
                  </button>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div role="group" aria-label={t("graph.depth")} className="flex gap-1">
        {DEPTHS.map((depth) => (
          <Button
            key={depth}
            type="button"
            size="xs"
            variant={focus.depth === depth ? "secondary" : "ghost"}
            aria-pressed={focus.depth === depth}
            onClick={() => focus.setDepth(depth)}
          >
            {depth === ALL_STEPS ? t("graph.allSteps") : t("graph.steps", { count: depth })}
          </Button>
        ))}
      </div>
      {focus.showAll && (
        <Button type="button" size="xs" variant="outline" onClick={focus.showAll}>
          {focus.showAllLabel ?? t("graph.showAll")}
        </Button>
      )}
    </div>
  )
}
