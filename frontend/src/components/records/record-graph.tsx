import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link, useNavigate } from "react-router-dom"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import type { MenuAction } from "@/components/graph/context-menu"
import { GraphFrame } from "@/components/graph/graph-frame"
import { ProblemAlert } from "@/components/problem-alert"
import { EntryCanvas } from "@/components/records/entry-canvas"
import { RecordSearch } from "@/components/records/record-search"
import { TechnicalDetails } from "@/components/technical-details"
import { Spinner } from "@/components/ui/spinner"
import { useGraphLeaves } from "@/hooks/use-graph-leaves"
import { targetOf, useEntryGraphFocus } from "@/hooks/use-neighbourhood"
import { toProblem } from "@/lib/api-errors"
import { pageOf, type EntryNode, type Target } from "@/lib/entry-graph"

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

/**
 * The records of a documentation project as a graph (WP-231): one record or term in the middle with what it links to and what links
 * to it (WP-042), its plain values as leaves (D3, at most 12, the rest with its page); a click moves the focus there and fetches
 * that neighbourhood, so a term shows the records of this project that use it. Starts on `start` (D1); read-only.
 */
export function RecordGraph({ project, start }: { project: ProjectDetailOut; start: Target | null }) {
  const { t } = useTranslation()
  const [address, setAddress] = useState<string | null>(null)
  const view = useEntryGraphFocus(project.slug, start, t("recordGraph.unnamed"))
  const focused = view.graph?.nodes.find((node) => node.id === view.controls.current)
  const { leaves, more } = useGraphLeaves(focused)
  const actions = useNodeActions(view.controls.focus, setAddress)
  const page = focused && pageOf(focused)
  return (
    <div className="grid gap-2">
      <GraphFrame
        focus={view.controls}
        search={<RecordSearch slug={project.slug} onPick={view.go} />}
        truncated={view.graph?.truncated ? t("recordGraph.truncated") : null}
        canvasKey={view.key}
      >
        {view.query.isLoading && <Spinner aria-label={t("common.loading")} />}
        {view.query.error && <ProblemAlert problem={toProblem(view.query.error)} />}
        {view.graph && view.controls.current && (
          <EntryCanvas
            graph={view.graph}
            focus={view.controls.current}
            leaves={leaves}
            onFocus={view.controls.focus}
            actionsFor={(id) => actions(view.graph?.nodes.find((node) => node.id === id))}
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
