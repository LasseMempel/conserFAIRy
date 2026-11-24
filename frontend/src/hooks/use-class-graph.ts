import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useAllResources } from "@/hooks/use-resources"
import type { BuiltOn } from "@/hooks/use-reuse"
import { pickLang, type LangMap } from "@/lib/lang"
import { OntologyGraphBuilder } from "@/lib/ontology-graph"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import { propertyFamilies } from "@/lib/property-family"
import type { Tree } from "@/lib/tree"
import { termClassesOf } from "@/lib/value-types"

/** The whole class graph (the shown part is cut by `GraphView`, WP-178) from the cached class tree and the property lists of the
 * property table (WP-054: no queries of its own, so a write that refetches them re-renders the graph); `relations`: the object
 * properties; `general`: the properties without "applies to" (WP-128). `options` say what is left out. The class list (the cache of
 * the term classes, `useTermClasses`) tells term classes apart (WP-193). `tooltip` names what a relation is based on and the
 * relations based on it (WP-129). */
export function useClassGraph(slug: string, tree: Tree, lang: string, options: GraphOptions, builtOn: BuiltOn) {
  const objects = useAllResources(slug, OBJECT_PROPERTY)
  const datatypes = useAllResources(slug, DATATYPE_PROPERTY)
  const classes = useAllResources(slug, CLASS)
  const terms = useMemo(() => termClassesOf(classes.data?.items ?? []), [classes.data])
  const { deprecated, foreign, imported } = options
  const builder = useMemo(
    () =>
      objects.data && datatypes.data
        ? new OntologyGraphBuilder(
            tree,
            [...objects.data.items, ...datatypes.data.items],
            lang,
            {
              deprecated,
              foreign,
              imported,
            },
            terms
          )
        : null,
    [tree, objects.data, datatypes.data, lang, deprecated, foreign, imported, terms]
  )
  const graph = useMemo(() => builder?.build() ?? null, [builder])
  const tooltip = useEdgeTooltip(objects.data?.items, builtOn, lang)
  return {
    graph,
    tooltip,
    general: builder?.general ?? [],
    relations: objects.data?.items ?? [],
    error: objects.error ?? datatypes.error,
  }
}

/** The tooltip of a relation's edges: "Based on …" and "More specific: …", in plain words; null when it has neither. */
function useEdgeTooltip(properties: ResourceOut[] | undefined, builtOn: BuiltOn, lang: string) {
  const { t } = useTranslation()
  const { elements } = builtOn
  const families = useMemo(() => {
    const own = new Map((properties ?? []).map((p) => [p.local_id ?? "", p.data.label as LangMap | undefined]))
    const uris = new Map(elements.map((e) => [e.uri, e.label]))
    return propertyFamilies(properties ?? [], {
      own: (id) => (own.has(id) ? (pickLang(own.get(id), lang)?.text ?? id) : null),
      builtOn: (uri) => uris.get(uri) ?? null,
      lang,
    })
  }, [properties, elements, lang])
  return (property: string): string | null => {
    const family = families.get(property)
    const parts = [
      family?.basedOn.length &&
        t("ontology.graph.edge.basedOn", { names: family.basedOn.map((n) => n.label).join(", ") }),
      family?.specific.length && t("ontology.graph.edge.specific", { names: family.specific.join(", ") }),
    ].filter((part): part is string => Boolean(part))
    return parts.length ? parts.join(" · ") : null
  }
}
