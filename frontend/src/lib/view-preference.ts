/** Per-project view choice in browser storage (ADR-0012: a browser preference is enough), one key per view kind. Storage may be unavailable.
 * `model`: the classes and properties pages of a data model, one choice for both (WP-226 D1, graph first: D2).
 * `records`: the records page of a documentation project (WP-231, table first: D2).
 * `deprecated`, `foreign`: whether the ontology views show entries no longer in use and classes of built-on data models (WP-128).
 * `panel`: whether a graph's side panel is open (WP-235 D1, closed first); one choice per browser and graph, so its key names the
 * graph's view kind (`records`, `model`) where the others name the project. */
const VIEWS = {
  concepts: ["table", "tree"],
  model: ["graph", "table"],
  records: ["table", "graph"],
  deprecated: ["hide", "show"],
  foreign: ["hide", "show"],
  panel: ["closed", "open"],
} as const

export type ViewKind = keyof typeof VIEWS
/** The kinds that switch between views of a browser (`ViewSwitch`); the others are shown/hidden switches. */
export type BrowserKind = "concepts" | "model" | "records"
export type ViewOf<K extends ViewKind> = (typeof VIEWS)[K][number]
export type ConceptView = ViewOf<"concepts">

/** The concept view keeps its original key, so choices made before WP-054 stay remembered. */
const key = (kind: ViewKind, slug: string) =>
  kind === "concepts" ? `conserfairy:view:${slug}` : `conserfairy:view:${kind}:${slug}`

/** The remembered view of a kind, else its first (default) view. */
export function readView<K extends ViewKind>(kind: K, slug: string): ViewOf<K> {
  const options: readonly string[] = VIEWS[kind]
  try {
    const stored = window.localStorage.getItem(key(kind, slug))
    return (stored !== null && options.includes(stored) ? stored : options[0]) as ViewOf<K>
  } catch {
    return options[0] as ViewOf<K>
  }
}

export function writeView<K extends ViewKind>(kind: K, slug: string, view: ViewOf<K>): void {
  try {
    window.localStorage.setItem(key(kind, slug), view)
  } catch {
    // Private mode or blocked storage: the choice just is not remembered.
  }
}

/** The views of a kind, in switch order. */
export function viewsOf<K extends ViewKind>(kind: K): readonly ViewOf<K>[] {
  return VIEWS[kind]
}
