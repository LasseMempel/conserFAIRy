/** The hierarchy fields a move in the tree writes (property hierarchies are out of scope, WP-033). */
export const MOVABLE: Record<string, string> = { "skos:Concept": "broader", "owl:Class": "subClassOf" }

/** A move of one entry: `from` the parent it was dragged away from (null: top level, or "Move to…"), `to` the new parent (null: top
 * level); `replace` ("Move to…") puts it under `to` only (D2). */
export type Move = { from: string | null; to: string | null; replace: boolean }

/** Called when an entry is dropped in the tree: `from` the parent row it was dragged out of, `to` the new parent (null: top level). */
export type OnMove = (id: string, from: string | null, to: string | null) => void

type Value = { ref?: string; uri?: string }

const isRef = (value: unknown, id?: string): boolean =>
  typeof value === "object" && value !== null && "ref" in value && (id === undefined || (value as Value).ref === id)

/**
 * The entry's data after a move. A single parent (`broader`) is replaced. Several parents (`subClassOf`): a drag swaps only the parent
 * it was dragged from (dropping on a parent it already has just removes the old one), "Move to…" replaces every parent in this
 * project; parents outside the project (web addresses) are not in the tree and stay.
 */
export function movedData(data: Record<string, unknown>, field: { name: string; multi: boolean }, move: Move): Record<string, unknown> {
  const { [field.name]: current, ...rest } = data
  const target = move.to ? { ref: move.to } : null
  if (!field.multi) return target ? { ...rest, [field.name]: target } : rest
  const list = Array.isArray(current) ? current : current ? [current] : []
  const kept = list.filter((value) => (move.replace ? !isRef(value) : !(move.from && isRef(value, move.from))))
  const next = target && !kept.some((value) => isRef(value, target.ref)) ? [...kept, target] : kept
  return next.length ? { ...rest, [field.name]: next } : rest
}
