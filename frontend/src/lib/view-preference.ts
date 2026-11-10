/** Per-project view choice in browser storage (ADR-0012: a browser preference is enough). Storage may be unavailable. */
export type ConceptView = "table" | "tree"

const key = (slug: string) => `conserfairy:view:${slug}`

export function readView(slug: string): ConceptView {
  try {
    return window.localStorage.getItem(key(slug)) === "tree" ? "tree" : "table"
  } catch {
    return "table"
  }
}

export function writeView(slug: string, view: ConceptView): void {
  try {
    window.localStorage.setItem(key(slug), view)
  } catch {
    // Private mode or blocked storage: the choice just is not remembered.
  }
}
