import { useMemo } from "react"
import { DATATYPE_PROPERTY, OBJECT_PROPERTY, useAllResources } from "@/hooks/use-resources"
import { layoutGraph } from "@/lib/graph-layout"
import { OntologyGraphBuilder } from "@/lib/ontology-graph"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import type { Tree } from "@/lib/tree"

/** The class graph around `focus` (else the roots) with its layout, from the cached class tree and the property lists of the property
 * table (WP-054: no queries of its own, so a write that refetches them re-renders the graph); `relations`: the object properties;
 * `general`: the properties without "applies to" (WP-128). `options` say what is left out; `editable`: own classes are sized for "+ value". */
export function useClassGraph(
  slug: string,
  tree: Tree,
  focus: string[],
  lang: string,
  options: GraphOptions,
  editable: boolean
) {
  const objects = useAllResources(slug, OBJECT_PROPERTY)
  const datatypes = useAllResources(slug, DATATYPE_PROPERTY)
  const { deprecated, foreign, imported } = options
  const builder = useMemo(
    () =>
      objects.data && datatypes.data
        ? new OntologyGraphBuilder(tree, [...objects.data.items, ...datatypes.data.items], lang, {
            deprecated,
            foreign,
            imported,
          })
        : null,
    [tree, objects.data, datatypes.data, lang, deprecated, foreign, imported]
  )
  const shown = useMemo(() => {
    if (!builder) return { graph: null, positions: null }
    const graph = builder.build(focus)
    return { graph, positions: layoutGraph(graph, editable) }
  }, [builder, focus, editable])
  return {
    ...shown,
    general: builder?.general ?? [],
    relations: objects.data?.items ?? [],
    error: objects.error ?? datatypes.error,
  }
}
