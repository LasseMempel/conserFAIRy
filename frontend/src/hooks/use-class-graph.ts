import { useMemo } from "react"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useAllResources } from "@/hooks/use-resources"
import { OntologyGraphBuilder } from "@/lib/ontology-graph"
import type { GraphOptions } from "@/lib/ontology-graph-filter"
import type { Tree } from "@/lib/tree"
import { termClassesOf } from "@/lib/value-types"

/** The whole class graph (the shown part is cut by `GraphView`, WP-178) from the cached class tree and the property lists of the
 * property table (WP-054: no queries of its own, so a write that refetches them re-renders the graph); `relations`: the object
 * properties; `general`: the properties without "applies to" (WP-128). `options` say what is left out. The class list (the cache of
 * the term classes, `useTermClasses`) tells term classes apart (WP-193). */
export function useClassGraph(slug: string, tree: Tree, lang: string, options: GraphOptions) {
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
  return {
    graph,
    general: builder?.general ?? [],
    relations: objects.data?.items ?? [],
    error: objects.error ?? datatypes.error,
  }
}
