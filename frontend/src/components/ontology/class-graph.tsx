import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { Connection as FlowConnection } from "@xyflow/react"
import type { ProjectOut } from "@/api/app/types.gen"
import { PointMenu } from "@/components/graph/context-menu"
import { GraphView } from "@/components/graph/graph-view"
import { ClassCanvas } from "@/components/ontology/class-canvas"
import { GeneralProperties } from "@/components/ontology/general-properties"
import { GraphLegend } from "@/components/ontology/graph-legend"
import { ConnectDialog, RemoveEdgeDialog } from "@/components/ontology/graph-dialogs"
import { ProblemAlert } from "@/components/problem-alert"
import { EntryDialogs } from "@/components/resources/entry-dialogs"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Spinner } from "@/components/ui/spinner"
import { useClassGraph } from "@/hooks/use-class-graph"
import { useClassPanel } from "@/hooks/use-class-panel"
import { useClassGraphMenus } from "@/hooks/use-class-graph-menus"
import { refOf, useGraphEdit, type Connection } from "@/hooks/use-graph-edit"
import type { FocusRequest } from "@/hooks/use-ontology-view"
import { useBuiltOn } from "@/hooks/use-reuse"
import type { NewItem } from "@/hooks/use-selected-item"
import { toProblem } from "@/lib/api-errors"
import { pickLang, type LangMap } from "@/lib/lang"
import { NODE_CAP, type GraphEdge, type GraphNode } from "@/lib/ontology-graph"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import type { Tree } from "@/lib/tree"

/** A focus follows relations only (WP-178 D1); "is a kind of" is drawn between shown classes but pulls in no parents. */
const followsRelation = (edge: GraphEdge) => edge.kind === "relation"
/** The search finds the classes that can be opened (D2: those the switches leave in), not targets outside the project. */
const openable = (node: GraphNode) => node.kind !== "foreign"

export type ClassGraphProps = {
  project: ProjectOut
  tree: Tree
  selected: string | null
  onSelect: (localId: string | null) => void
  /** "New child here" from a class's menu. */
  onCreate?: (item: NewItem) => void
  /** The class whose edit form has unsaved changes: no connection starts from it (WP-118). */
  blocked: string | null
  /** "New relation from A to B": opens the form of a new relation with these values (domain A, range B). */
  onRelation: (values: Record<string, unknown>) => void
  /** What is left out (WP-128): entries no longer in use, classes of built-on data models. */
  options: GraphOptions
  /** A choice in the table beside the graph: focuses its class (WP-129). */
  focus?: FocusRequest | null
  /** The property whose edges stand out (the one selected on the properties page, D3). */
  highlight?: string | null
}

/** The classes as a graph (WP-054) on the shared graph view (WP-178): focused on the selected class with what its relations reach,
 * else all (at most `NODE_CAP`); a breadcrumb, "show all" and a search move the focus. Same caches as the class tree and the property
 * table, so edits re-render it. Editors connect classes by dragging (WP-118, `useGraphEdit`); "+ value" on a class starts a new
 * property that applies to it (WP-128). A class's actions and an edge's ("Open relation", "Remove…") are in one menu at the pointer (WP-191,
 * `useClassGraphMenus`). Properties without "applies to" are listed below the graph; a relation's edge names what it is based on
 * (WP-129). */
export function ClassGraph(props: ClassGraphProps) {
  const { project, tree, selected, onSelect, onCreate, blocked, onRelation, options, focus, highlight } = props
  const { t, i18n } = useTranslation()
  const [connection, setConnection] = useState<Connection | null>(null)
  const lang = i18n.language.split("-")[0]
  const edit = useGraphEdit(project, tree, blocked)
  const menus = useClassGraphMenus({ project, tree, edit, blocked, onSelect, onCreate, onRelation })
  const builtOn = useBuiltOn(project)
  const { graph, relations, general, error, tooltip } = useClassGraph(project.slug, tree, lang, options, builtOn)
  const groups = useClassPanel(graph?.nodes, builtOn)
  const own = relations.flatMap((r) =>
    r.local_id && edit.canRelate(r.local_id)
      ? [{ id: r.local_id, label: pickLang(r.data.label as LangMap | undefined, lang)?.text ?? r.local_id }]
      : []
  )
  const nodeOf = (id: string) => graph?.nodes.find((n) => n.id === id)
  const valid = ({ source, target }: Pick<FlowConnection, "source" | "target">) => {
    const [from, to] = [nodeOf(source), nodeOf(target)]
    return Boolean(from && to && from.id !== to.id && edit.canStart(from) && edit.canEnd(to))
  }
  const onConnect = (c: FlowConnection) => {
    if (valid(c)) setConnection({ source: nodeOf(c.source)!, target: nodeOf(c.target)! })
  }
  const onEdge = (id: string, at: { x: number; y: number }) => {
    const found = graph?.edges.find((g) => g.id === id)
    if (found) menus.openEdge(found, at)
  }
  const onValue = (id: string) => {
    const node = nodeOf(id)
    if (node && edit.canStart(node)) onRelation({ domain: [refOf(node)] })
  }
  const callbacks = { onOpen: onSelect, onValue, canStart: edit.canStart, canEnd: edit.canEnd, editable: edit.editable }
  const removing = menus.removing
  if (error) return <ProblemAlert problem={toProblem(error)} />
  if (!graph) return <Spinner aria-label={t("common.loading")} />
  if (!graph.nodes.length) return <p className="text-sm text-muted-foreground">{t("ontology.graph.empty")}</p>
  return (
    <div className="grid gap-2">
      <GraphLegend kinds={new Set(graph.nodes.map((node) => node.kind))} />
      <MoveFeedback notice={edit.notice ?? menus.moved} mutation={edit.mutation} />
      {edit.refusal && (
        <Alert variant="destructive">
          <AlertDescription>{edit.refusal}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3">
        <GraphView
          graph={graph}
          follows={followsRelation}
          cap={NODE_CAP}
          selected={selected}
          request={focus}
          onSelect={onSelect}
          searchable={openable}
          panel={{ view: "model", groups }}
          truncated={t("ontology.graph.truncated", { count: NODE_CAP })}
        >
          {(shown, focusOn) => (
            <ClassCanvas
              shown={shown}
              selected={selected}
              callbacks={{ ...callbacks, actionsFor: (node) => menus.nodeActions(node, focusOn) }}
              extras={{ tooltip, highlight }}
              valid={valid}
              onConnect={onConnect}
              onEdge={onEdge}
              onNode={(id, at) => {
                const node = nodeOf(id)
                if (node) menus.openNode(node, at, focusOn)
              }}
            />
          )}
        </GraphView>
        <GeneralProperties items={general} onOpen={onSelect} />
      </div>
      {connection && (
        <ConnectDialog
          connection={connection}
          relations={own}
          onClose={() => setConnection(null)}
          onKindOf={() => edit.kindOf(connection)}
          onRelation={() => onRelation({ domain: [refOf(connection.source)], range: [refOf(connection.target)] })}
          onExisting={(relation) => edit.relate(connection, relation)}
        />
      )}
      {menus.menu && <PointMenu {...menus.menu} onClose={menus.closeMenu} />}
      {removing && (
        <RemoveEdgeDialog
          edge={removing}
          source={nodeOf(removing.source)?.label ?? removing.source}
          target={nodeOf(removing.target)?.label ?? removing.target}
          onRemove={(end) => edit.remove(removing, end)}
          onClose={menus.stopRemoving}
        />
      )}
      <EntryDialogs
        slug={project.slug}
        dialog={menus.entry.dialog}
        tree={tree}
        refs={menus.refs}
        onClose={menus.entry.close}
        onDeleted={(id) => id === selected && onSelect(null)}
        onMoved={menus.setMoved}
      />
    </div>
  )
}
