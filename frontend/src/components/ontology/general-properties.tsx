import { useTranslation } from "react-i18next"
import type { GeneralProperty } from "@/lib/ontology-graph"

/** "For every kind of thing" beside the graph (WP-128): the properties without "applies to", which no edge or class shows; each
 * opens its detail. Nothing when there are none. */
export function GeneralProperties({ items, onOpen }: { items: GeneralProperty[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation()
  if (!items.length) return null
  return (
    <section
      className="grid content-start gap-2 rounded-md border p-3 text-sm"
      aria-label={t("ontology.graph.general")}
    >
      <h3 className="font-medium">{t("ontology.graph.general")}</h3>
      <p className="text-xs text-muted-foreground">{t("ontology.graph.generalHint")}</p>
      <ul className="grid gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="text-left underline-offset-2 hover:underline"
              onClick={() => onOpen(item.id)}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
