import { useCallback } from "react"
import { mayBuildOn, type ReusingProject } from "@/hooks/use-reuse"
import { useView } from "@/hooks/use-view"
import { isDeprecated, type GraphOptions } from "@/lib/ontology-graph-filter"
import { isForeign } from "@/lib/resources"
import type { Tree } from "@/lib/tree"

/**
 * The switches above the class list and graph (WP-128), remembered per project: entries no longer in use (hidden by default, also in
 * the property table) and the classes of the data models the ontology builds on (hidden by default; only offered when it builds on
 * one). Hiding entries no longer in use ends the selection of a hidden entry (`selected`, `select`).
 */
export function useOntologyFilters(
  project: ReusingProject,
  tree?: Tree,
  selected: string | null = null,
  select: (id: string | null) => void = () => {}
) {
  const [deprecatedView, setDeprecatedView] = useView("deprecated", project.slug)
  const [foreignView, setForeignView] = useView("foreign", project.slug)
  const buildsOn = mayBuildOn(project) && (project.imports ?? []).length > 0
  const deprecated = deprecatedView === "show"
  const { effective_namespace } = project
  const imported = useCallback((id: string) => isForeign({ effective_namespace }, id), [effective_namespace])
  const options: GraphOptions = { deprecated, foreign: !buildsOn || foreignView === "show", imported }
  const setDeprecated = (on: boolean) => {
    setDeprecatedView(on ? "show" : "hide")
    if (!on && selected && isDeprecated(tree?.nodes.get(selected)?.status)) select(null)
  }
  const setForeign = (on: boolean) => setForeignView(on ? "show" : "hide")
  return { options, buildsOn, setDeprecated, setForeign }
}

export type OntologyFilters = ReturnType<typeof useOntologyFilters>
