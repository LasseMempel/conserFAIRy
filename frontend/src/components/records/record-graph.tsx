import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useNavigate } from "react-router-dom"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import type { MenuAction } from "@/components/graph/context-menu"
import { GraphFrame } from "@/components/graph/graph-frame"
import { GraphPanel } from "@/components/graph/graph-panel"
import { ProblemAlert } from "@/components/problem-alert"
import { EntryCanvas } from "@/components/records/entry-canvas"
import { RecordSearch } from "@/components/records/record-search"
import { TechnicalDetails } from "@/components/technical-details"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { useGraphLeaves } from "@/hooks/use-graph-leaves"
import { targetOf, useEntryGraphFocus } from "@/hooks/use-neighbourhood"
import { useRecordPanel } from "@/hooks/use-record-panel"
import { toProblem } from "@/lib/api-errors"
import { filterGraph, GRAPH_CAP, pageOf, type EntryNode } from "@/lib/entry-graph"

/** "Open" and "Focus here" of a node (Task 1): a readable entry opens its page, an address shows in the technical details. */
function useNodeActions(focus: (id: string) => void, showAddress: (uri: string | null) => void) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (node: EntryNode | undefined): MenuAction[] => {
    if (!node) return []
    const page = pageOf(node)
    const open = {
      id: "open",
      label: t("recordGraph.open"),
      run: () => (page ? navigate(page) : showAddress(node.uri)),
    }
    const here = { id: "focus", label: t("graph.focusHere"), run: () => focus(node.id) }
    return targetOf(node) ? [open, here] : [open]
  }
}

/** The note above the graph: a whole project too large to show at once (D5), else what the cap left out and how to see more. */
function useGraphNote(view: { tooLarge: boolean; graph?: { truncated: boolean } }): string | null {
  const { t } = useTranslation()
  if (view.tooLarge) return t("recordGraph.tooLarge", { count: GRAPH_CAP })
  return view.graph?.truncated ? t("recordGraph.truncated", { count: GRAPH_CAP }) : null
}

/**
 * The records of a documentation project as a graph (WP-231): the whole project when it fits under the cap (WP-234 D5), else one
 * record or term in the middle with what it links to and what links to it (WP-042), any number of steps (D1), its plain values as
 * leaves (D3, at most 12, the rest with its page); a click moves the focus there and fetches that neighbourhood, so a term shows the
 * records of this project that use it. The side panel (WP-235) lists the records by class, hides classes and terms. Read-only.
 */
export function RecordGraph({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const [address, setAddress] = useState<string | null>(null)
  const view = useEntryGraphFocus(project.slug, t("recordGraph.unnamed"))
  const panel = useRecordPanel(project, view.go)
  const current = view.controls.current
  const graph = useMemo(
    () => view.graph && filterGraph(view.graph, panel.filter, current),
    [view.graph, panel.filter, current]
  )
  const note = useGraphNote(view)
  const focused = graph?.nodes.find((node) => node.id === current)
  const { leaves, more } = useGraphLeaves(focused)
  const actions = useNodeActions(view.controls.focus, setAddress)
  const page = focused && pageOf(focused)
  return (
    <div className="grid gap-2">
      <GraphFrame
        focus={{ ...view.controls, showAllLabel: t("recordGraph.wholeProject") }}
        search={<RecordSearch slug={project.slug} onPick={view.go} />}
        truncated={note}
        canvasKey={`${view.key}:${panel.filterKey}`}
        panel={{
          view: "records",
          render: (search) => (
            <GraphPanel search={search} groups={panel.groups} selected={current} onPick={panel.pick}>
              <Label className="flex items-center gap-2 text-sm font-normal">
                <Checkbox checked={panel.terms} onCheckedChange={(next) => panel.setTerms(next === true)} />
                {t("recordGraph.showTerms")}
              </Label>
            </GraphPanel>
          ),
        }}
      >
        {view.query.isLoading && <Spinner aria-label={t("common.loading")} />}
        {view.query.error && <ProblemAlert problem={toProblem(view.query.error)} />}
        {graph && (
          <EntryCanvas
            graph={graph}
            focus={current}
            leaves={leaves}
            onFocus={view.controls.focus}
            actionsFor={(id) => actions(graph.nodes.find((node) => node.id === id))}
          />
        )}
      </GraphFrame>
      {more > 0 && page && (
        <Link to={page} className="text-sm underline underline-offset-2">
          {t("recordGraph.more", { count: more })}
        </Link>
      )}
      {address && (
        <TechnicalDetails
          key={address}
          defaultOpen
          rows={[{ label: t("recordGraph.address"), value: address, copy: address, mono: true }]}
        />
      )}
    </div>
  )
}
