import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { PanelGroup } from "@/components/graph/graph-panel"
import type { BuiltOn } from "@/hooks/use-reuse"
import { pickLang } from "@/lib/lang"
import type { GraphNode } from "@/lib/ontology-graph"

/**
 * The groups of the class graph's side panel (WP-236): the classes of this data model first, then one group per data model it
 * builds on (the classes taken from it, `builtOn.sourceOf`; a class of unknown origin goes to the only model it builds on).
 * Classes outside the project are not listed (they cannot be opened). Hiding stays with the filters above the graph (D1).
 */
export function useClassPanel(nodes: GraphNode[] | undefined, builtOn: BuiltOn): PanelGroup[] {
  const { t, i18n } = useTranslation()
  const { imports, sourceOf } = builtOn
  return useMemo(() => {
    const own: PanelGroup = { id: "own", label: t("ontology.graph.thisModel"), items: [] }
    const taken = new Map(
      imports.map((from): [string, PanelGroup] => [
        from.project,
        { id: from.project, label: pickLang(from.title, i18n.language)?.text ?? from.project, items: [] },
      ])
    )
    for (const node of nodes ?? []) {
      if (node.kind === "foreign") continue
      const source =
        node.kind === "builtOn" ? (sourceOf(node.id) ?? (imports.length === 1 ? imports[0].project : null)) : null
      const group = (source && taken.get(source)) || own
      group.items!.push({ id: node.id, label: node.label })
    }
    return [own, ...taken.values()]
      .filter((group) => group.items!.length)
      .map((group) => ({ ...group, count: group.items!.length }))
  }, [nodes, imports, sourceOf, t, i18n.language])
}
