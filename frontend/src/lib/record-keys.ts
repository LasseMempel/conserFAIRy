import type { ProfileField, ProfileStep } from "@/lib/profile-draft"

/** Local name of an IRI (backend `local_name`). */
function localName(iri: string): string {
  const trimmed = iri.replace(/[/#]+$/, "")
  return trimmed.split("#").pop()!.split("/").pop()!
}

const stepId = (s: ProfileStep) => JSON.stringify([s.property, Boolean(s.inverse), s.class ?? null])

type Node = { step: ProfileStep | null; key: string; children: Map<string, Node>; field?: ProfileField }

function assignKeys(node: Node): void {
  const shared = new Map<string, number>()
  const id = (s: ProfileStep) => `${s.property} ${Boolean(s.inverse)}`
  for (const child of node.children.values()) shared.set(id(child.step!), (shared.get(id(child.step!)) ?? 0) + 1)
  const used = new Set<string>()
  for (const child of node.children.values()) {
    const step = child.step!
    let key = (step.inverse ? "^" : "") + localName(step.property)
    if (shared.get(id(step))! > 1) key += "@" + localName(step.class ?? "value")
    const base = key
    for (let n = 2; used.has(key); n++) key = `${base}~${n}`
    used.add(key)
    child.key = key
    assignKeys(child)
  }
}

/**
 * Record key path (`/`-joined keys) of every field, keyed by the field object: the same keys as the backend `ProfileTree`
 * (`field_keys`), which the class form's `identifier_field` names. Linked lists have no key in the data and are left out.
 */
export function recordKeyPaths(fields: ProfileField[]): Map<ProfileField, string> {
  const root: Node = { step: null, key: "", children: new Map() }
  const sorted = fields
    .filter((f) => f.nesting !== "list")
    .sort((a, b) => a.order - b.order || a.path.length - b.path.length)
  for (const field of sorted) {
    let node = root
    for (const step of field.path) {
      const id = stepId(step)
      if (!node.children.has(id)) node.children.set(id, { step, key: "", children: new Map() })
      node = node.children.get(id)!
    }
    node.field = field
  }
  assignKeys(root)
  const found = new Map<ProfileField, string>()
  const walk = (node: Node, prefix: string) => {
    for (const child of node.children.values()) {
      const path = prefix + child.key
      if (child.field) found.set(child.field, path)
      walk(child, path + "/")
    }
  }
  walk(root, "")
  return found
}
