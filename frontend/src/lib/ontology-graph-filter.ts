import type { ResourceOut } from "@/api/app/types.gen"
import { graphIdOf, targetsOf } from "@/lib/ontology-relations"
import { withoutNodes, type Tree } from "@/lib/tree"

/** What the class graph shows (WP-128). `deprecated`: classes and properties no longer in use (default hidden, D2). `foreign`: the
 * classes taken from the data models the ontology builds on (`imported`) that are only parents; hidden, the graph keeps the ones the
 * model uses (WP-193 D4). */
export type GraphOptions = { deprecated: boolean; foreign: boolean; imported: (id: string) => boolean }

export const GRAPH_DEFAULTS: GraphOptions = { deprecated: false, foreign: true, imported: () => false }

/** Whether an entry of the tree or a property list is no longer in use. */
export const isDeprecated = (status: string | undefined) => status === "deprecated"

type Property = Pick<ResourceOut, "status" | "data">

/** The graph's view of a class tree under `GraphOptions`: the hierarchy it walks and which classes it leaves out. */
export class GraphFilter {
  /** The classes the graph walks ("is a kind of" only between them); a class whose parents are all left out becomes a root. */
  readonly hierarchy: Tree
  private readonly tree: Tree
  private readonly options: GraphOptions
  /** The classes a drawn property applies to or points to (a relation's ends, a value's class). */
  private readonly used: Set<string>

  /** `properties`: the object and datatype properties of the graph; those it draws say which classes the model uses. */
  constructor(tree: Tree, options: Partial<GraphOptions> = {}, properties: Property[] = []) {
    this.tree = tree
    this.options = { ...GRAPH_DEFAULTS, ...options }
    this.used = new Set(
      properties
        .filter((p) => this.shows(p))
        .flatMap((p) => [...targetsOf(p.data.domain), ...targetsOf(p.data.range)].map((t) => graphIdOf(tree, t)))
    )
    this.hierarchy = withoutNodes(tree, (id) => this.dropped(id) || this.hidden(id))
  }

  /** A class of the project that is not drawn at all (no longer in use, while those are hidden). */
  dropped(id: string): boolean {
    return !this.options.deprecated && isDeprecated(this.tree.nodes.get(id)?.status)
  }

  /** A class taken from a built-on data model that is only a parent of other classes (no relation, no values), while those are
   * hidden (D4). A class taken in on its own, or one the model relates to, stays. */
  hidden(id: string): boolean {
    if (this.options.foreign || !this.tree.nodes.has(id) || this.dropped(id) || !this.options.imported(id)) return false
    const parent = (this.tree.children.get(id) ?? []).some((child) => !this.dropped(child))
    return parent && !this.used.has(id)
  }

  /** A class taken from a data model the ontology builds on (shown or not). */
  imported(id: string): boolean {
    return this.options.imported(id)
  }

  /** Whether a property is drawn (as an edge or a value on its classes). */
  shows(property: Pick<ResourceOut, "status">): boolean {
    return this.options.deprecated || !isDeprecated(property.status)
  }
}
