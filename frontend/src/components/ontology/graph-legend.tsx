import { useTranslation } from "react-i18next"
import { KIND_LOOK } from "@/components/ontology/class-kind"
import { KindIcon } from "@/components/ontology/class-node"
import type { GraphEdge, GraphNodeKind } from "@/lib/ontology-graph"
import { cn } from "@/lib/utils"

/** The order of the kinds in the legend. */
const KINDS: GraphNodeKind[] = ["own", "term", "builtOn", "foreign"]

/** A short line with its arrowhead as in the graph: closed for "is a kind of", open and dashed for relations. */
function LegendLine({ kind }: { kind: GraphEdge["kind"] }) {
  return (
    <svg className="h-3 w-9 text-muted-foreground" viewBox="0 0 36 12" aria-hidden="true">
      <line
        x1="1"
        y1="6"
        x2="28"
        y2="6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray={kind === "relation" ? "4 3" : undefined}
      />
      {kind === "kindOf" ? (
        <path d="M27 1 L35 6 L27 11 Z" fill="currentColor" />
      ) : (
        <path d="M28 1 L35 6 L28 11" fill="none" stroke="currentColor" strokeWidth="1.5" />
      )}
    </svg>
  )
}

/** A small box in the look of a kind of class (`KIND_LOOK`), with its icon. */
function LegendBox({ kind }: { kind: GraphNodeKind }) {
  return (
    <span className={cn("inline-flex h-4 w-6 items-center justify-center rounded-md border", KIND_LOOK[kind])}>
      <KindIcon kind={kind} className="size-3" />
    </span>
  )
}

/** What the lines and the kinds of boxes of the class graph mean; `kinds`: the kinds of classes the graph has (only those are named). */
export function GraphLegend({ kinds }: { kinds: ReadonlySet<GraphNodeKind> }) {
  const { t } = useTranslation()
  return (
    <dl
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      aria-label={t("ontology.graph.legend")}
    >
      {(["kindOf", "relation"] as const).map((kind) => (
        <div key={kind} className="flex items-center gap-1.5">
          <dt>
            <LegendLine kind={kind} />
          </dt>
          <dd>{t(kind === "kindOf" ? "ontology.graph.legendKindOf" : "ontology.graph.legendRelation")}</dd>
        </div>
      ))}
      {KINDS.filter((kind) => kinds.has(kind)).map((kind) => (
        <div key={kind} className="flex items-center gap-1.5">
          <dt aria-hidden="true">
            <LegendBox kind={kind} />
          </dt>
          <dd>{t(`ontology.graph.kind.${kind}`)}</dd>
        </div>
      ))}
    </dl>
  )
}
