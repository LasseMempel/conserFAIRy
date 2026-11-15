import { useMemo } from "react"
import { DATATYPE_PROPERTY, OBJECT_PROPERTY, useAllResources } from "@/hooks/use-resources"
import { layoutGraph } from "@/lib/graph-layout"
import { OntologyGraphBuilder } from "@/lib/ontology-graph"
import type { Tree } from "@/lib/tree"

/** The class graph around `focus` (else the roots) with its layout, from the cached class tree and the property lists of the property
 * table (WP-054: no queries of its own, so a write that refetches them re-renders the graph); `relations`: the object properties. */
export function useClassGraph(slug: string, tree: Tree, focus: string[], lang: string) {
  const objects = useAllResources(slug, OBJECT_PROPERTY)
  const datatypes = useAllResources(slug, DATATYPE_PROPERTY)
  const builder = useMemo(
    () =>
      objects.data && datatypes.data
        ? new OntologyGraphBuilder(tree, [...objects.data.items, ...datatypes.data.items], lang)
        : null,
    [tree, objects.data, datatypes.data, lang]
  )
  const shown = useMemo(() => {
    if (!builder) return { graph: null, positions: null }
    const known = focus.filter((id) => tree.nodes.has(id))
    const graph = builder.build(known.length ? known : tree.roots)
    return { graph, positions: layoutGraph(graph) }
  }, [builder, focus, tree])
  return { ...shown, relations: objects.data?.items ?? [], error: objects.error ?? datatypes.error }
}
