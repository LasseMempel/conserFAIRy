import { useTranslation } from "react-i18next"
import type { GraphEdge } from "@/lib/ontology-graph"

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

/** What the lines and the muted boxes of the class graph mean. */
export function GraphLegend() {
  const { t } = useTranslation()
  return (
    <dl
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      aria-label={t("ontology.graph.legend")}
    >
      <div className="flex items-center gap-1.5">
        <dt>
          <LegendLine kind="kindOf" />
        </dt>
        <dd>{t("ontology.graph.legendKindOf")}</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt>
          <LegendLine kind="relation" />
        </dt>
        <dd>{t("ontology.graph.legendRelation")}</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="inline-block h-3 w-5 rounded-md border border-dashed bg-muted" aria-hidden="true" />
        <dd>{t("ontology.graph.legendForeign")}</dd>
      </div>
    </dl>
  )
}
