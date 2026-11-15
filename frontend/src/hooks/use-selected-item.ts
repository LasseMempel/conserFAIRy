import { useSearchParams } from "react-router-dom"

/** A new entry being written in the detail panel: its type and, for "New child here", the parent's local id; `values` it starts with
 * (a relation drawn in the graph, WP-118) are not kept in the URL. */
export type NewItem = { type: string; parent: string | null; values?: Record<string, unknown> }

/**
 * The resource opened in the detail panel, kept in the URL (`?item=<local_id>`, or `?new=<type>&parent=<local_id>` while a new entry
 * is written) so a reload or link reopens it. Selecting an entry ends the new one and vice versa.
 */
export function useSelectedItem(): [
  string | null,
  (localId: string | null) => void,
  NewItem | null,
  (item: NewItem) => void,
] {
  const [params, setParams] = useSearchParams()
  const update = (set: (next: URLSearchParams) => void) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const key of ["item", "new", "parent"]) next.delete(key)
      set(next)
      return next
    })
  const select = (localId: string | null) =>
    update((next) => {
      if (localId) next.set("item", localId)
    })
  const create = ({ type, parent }: NewItem) =>
    update((next) => {
      next.set("new", type)
      if (parent) next.set("parent", parent)
    })
  const type = params.get("new")
  return [params.get("item"), select, type ? { type, parent: params.get("parent") } : null, create]
}
