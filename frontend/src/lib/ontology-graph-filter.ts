import type { ResourceOut } from "@/api/app/types.gen"
import { withoutNodes, type Tree } from "@/lib/tree"

/** What the class graph shows (WP-128). `deprecated`: classes and properties no longer in use (default hidden, D2). `foreign`: the
 * classes taken from the data models the ontology builds on (`imported`); hidden, those that end a relation stay as muted nodes. */
export type GraphOptions = { deprecated: boolean; foreign: boolean; imported: (id: string) => boolean }

export const GRAPH_DEFAULTS: GraphOptions = { deprecated: false, foreign: true, imported: () => false }

/** Whether an entry of the tree or a property list is no longer in use. */
export const isDeprecated = (status: string | undefined) => status === "deprecated"

/** The graph's view of a class tree under `GraphOptions`: the hierarchy it walks and how a class outside it is drawn. */
export class GraphFilter {
  /** The classes the graph walks ("is a kind of" only between them); a class whose parents are all left out becomes a root. */
  readonly hierarchy: Tree
  private readonly tree: Tree
  private readonly options: GraphOptions

  constructor(tree: Tree, options: Partial<GraphOptions> = {}) {
    this.tree = tree
    this.options = { ...GRAPH_DEFAULTS, ...options }
    this.hierarchy = withoutNodes(tree, (id) => this.dropped(id) || this.muted(id))
  }

  /** A class of the project that is not drawn at all (no longer in use, while those are hidden). */
  dropped(id: string): boolean {
    return !this.options.deprecated && isDeprecated(this.tree.nodes.get(id)?.status)
  }

  /** A class taken from a built-on data model while those are hidden: drawn only as a muted end of a relation. */
  muted(id: string): boolean {
    return !this.options.foreign && this.tree.nodes.has(id) && !this.dropped(id) && this.options.imported(id)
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
