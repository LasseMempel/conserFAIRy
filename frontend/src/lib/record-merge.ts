import { refKind, type Schema } from "@/components/record-form/schema"

/**
 * Three-way merge of record data (WP-024 D7): after a stale save, `base` = the record as loaded, `mine` = the form state,
 * `theirs` = the newer saved version from the 409 body; on restoring a browser draft, `base` = what the draft started from (WP-074).
 *
 * Units are compared whole: scalar leaves by JSON pointer, every array (a repeating step) and every value object. Which objects are
 * value objects (a concept or a reference) the structure schema says (`$ref` to `#/$defs/concept|reference`), never key names:
 * record keys are property local names, so a section can have a field called `identifier` (WP-074, AUDIT-22). Without a schema,
 * every object is a section. A unit changed on one side only is taken from that side; changed on both sides to different values
 * it is a conflict, and the merged data keeps mine until the user picks a side.
 */
type Data = Record<string, unknown>
type Unit = { path: string[]; value: unknown }
export type MergeConflict = { pointer: string; path: string[]; mine: unknown; theirs: unknown }
export type MergeResult = { merged: Data; conflicts: MergeConflict[] }

function isUnit(value: unknown, schema: Schema | undefined): boolean {
  if (Array.isArray(value) || value === null || typeof value !== "object") return true
  return Boolean(schema && (schema.type === "array" || refKind(schema)))
}

function toPointer(path: string[]): string {
  return path.map((part) => "/" + part.replaceAll("~", "~0").replaceAll("/", "~1")).join("")
}

function units(
  value: unknown,
  schema: Schema | undefined,
  path: string[] = [],
  out = new Map<string, Unit>()
): Map<string, Unit> {
  if (path.length && isUnit(value, schema)) {
    out.set(toPointer(path), { path, value })
    return out
  }
  for (const [key, child] of Object.entries((value ?? {}) as Data))
    units(child, schema?.properties?.[key], [...path, key], out)
  return out
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function put(target: Data, path: string[], value: unknown): void {
  let node = target
  for (const key of path.slice(0, -1)) {
    if (!node[key] || typeof node[key] !== "object" || Array.isArray(node[key])) node[key] = {}
    node = node[key] as Data
  }
  node[path[path.length - 1]] = value
}

function build(chosen: Unit[]): Data {
  const data: Data = {}
  for (const unit of chosen) if (unit.value !== undefined) put(data, unit.path, unit.value)
  return data
}

export function mergeRecords(base: Data, mine: Data, theirs: Data, structure?: Schema): MergeResult {
  const [b, m, t] = [units(base, structure), units(mine, structure), units(theirs, structure)]
  const pointers = new Set([...b.keys(), ...m.keys(), ...t.keys()])
  const chosen: Unit[] = []
  const conflicts: MergeConflict[] = []
  for (const at of pointers) {
    const path = (m.get(at) ?? t.get(at) ?? b.get(at))!.path
    const [vb, vm, vt] = [b.get(at)?.value, m.get(at)?.value, t.get(at)?.value]
    if (same(vm, vt) || same(vt, vb)) chosen.push({ path, value: vm })
    else if (same(vm, vb)) chosen.push({ path, value: vt })
    else {
      conflicts.push({ pointer: at, path, mine: vm, theirs: vt })
      chosen.push({ path, value: vm })
    }
  }
  return { merged: build(chosen), conflicts }
}

/** Apply the user's choice per conflict (`theirs` for the listed pointers, mine otherwise) to a merge result. */
export function resolveConflicts(result: MergeResult, takeTheirs: ReadonlySet<string>): Data {
  const merged = structuredClone(result.merged)
  for (const conflict of result.conflicts) {
    if (!takeTheirs.has(conflict.pointer)) continue
    if (conflict.theirs === undefined) removeAt(merged, conflict.path)
    else put(merged, conflict.path, conflict.theirs)
  }
  return merged
}

function removeAt(target: Data, path: string[]): void {
  let node: unknown = target
  for (const key of path.slice(0, -1)) node = (node as Data | undefined)?.[key]
  if (node && typeof node === "object") delete (node as Data)[path[path.length - 1]]
}
