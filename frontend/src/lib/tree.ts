import type { TreeNode } from "@/api/app/types.gen"

/** A hierarchy built from the flat nodes of `GET …/resources/tree` (a node with several parents comes in several rows). */
export type Tree = {
  roots: string[]
  children: Map<string, string[]>
  parents: Map<string, string[]>
  nodes: Map<string, { label: string | null; status: string }>
}

export function buildTree(rows: TreeNode[]): Tree {
  const tree: Tree = { roots: [], children: new Map(), parents: new Map(), nodes: new Map() }
  for (const row of rows) {
    if (!tree.nodes.has(row.local_id)) tree.nodes.set(row.local_id, { label: row.label, status: row.status })
    if (row.parent === null) {
      if (!tree.roots.includes(row.local_id)) tree.roots.push(row.local_id)
      continue
    }
    tree.children.set(row.parent, [...(tree.children.get(row.parent) ?? []), row.local_id])
    tree.parents.set(row.local_id, [...(tree.parents.get(row.local_id) ?? []), row.parent])
  }
  const byLabel = (a: string, b: string) => labelOf(tree, a).localeCompare(labelOf(tree, b))
  tree.roots.sort(byLabel)
  for (const list of tree.children.values()) list.sort(byLabel)
  return tree
}

export function labelOf(tree: Tree, id: string): string {
  return tree.nodes.get(id)?.label ?? id
}

/** The chain from a root to `id` (excluding `id`), following the first parent. */
export function ancestorsOf(tree: Tree, id: string): string[] {
  const chain: string[] = []
  const seen = new Set([id])
  let current = tree.parents.get(id)?.[0]
  while (current && !seen.has(current)) {
    chain.unshift(current)
    seen.add(current)
    current = tree.parents.get(current)?.[0]
  }
  return chain
}

/** Nodes whose label or id contains `query` (case-insensitive), plus all their ancestors so the path stays visible. */
export function filterTree(tree: Tree, query: string): { visible: Set<string>; matches: Set<string> } {
  const needle = query.trim().toLowerCase()
  const matches = new Set<string>()
  for (const [id, node] of tree.nodes) {
    if ((node.label ?? "").toLowerCase().includes(needle) || id.toLowerCase().includes(needle)) matches.add(id)
  }
  const visible = new Set(matches)
  const climb = (id: string) => {
    for (const parent of tree.parents.get(id) ?? []) {
      if (!visible.has(parent)) {
        visible.add(parent)
        climb(parent)
      }
    }
  }
  matches.forEach(climb)
  return { visible, matches }
}

/** The in-project parents of `id` (several for a class with several superclasses), empty for a root. */
export function parentsOf(tree: Tree, id: string): string[] {
  return tree.parents.get(id) ?? []
}

/** Every entry below `id`, at any depth (a move onto one of them would put `id` below itself). */
export function descendantsOf(tree: Tree, id: string): Set<string> {
  const found = new Set<string>()
  const stack = [...(tree.children.get(id) ?? [])]
  while (stack.length) {
    const next = stack.pop()!
    if (found.has(next) || next === id) continue
    found.add(next)
    stack.push(...(tree.children.get(next) ?? []))
  }
  return found
}

/** Up to `max` entries whose label or code contains `query`, sorted by label; `exclude` (e.g. the edited entry) is left out. */
export function searchTree(
  tree: Tree | undefined,
  query: string,
  exclude: ReadonlySet<string> = new Set(),
  max = 8
): string[] {
  const needle = query.trim().toLowerCase()
  if (!tree || !needle) return []
  const hits: string[] = []
  for (const [id, node] of tree.nodes) {
    if (!exclude.has(id) && ((node.label ?? "").toLowerCase().includes(needle) || id.toLowerCase().includes(needle)))
      hits.push(id)
    if (hits.length === max) break
  }
  return hits.sort((a, b) => labelOf(tree, a).localeCompare(labelOf(tree, b)))
}

/** The same tree with only the nodes `keep` accepts (e.g. the term classes a picker offers); the hierarchy is not needed for search. */
export function pickNodes(tree: Tree | undefined, keep: (id: string) => boolean): Tree | undefined {
  if (!tree) return undefined
  return {
    roots: [],
    children: new Map(),
    parents: new Map(),
    nodes: new Map([...tree.nodes].filter(([id]) => keep(id))),
  }
}

/** The same hierarchy without the nodes `hide` accepts (e.g. deprecated entries); a node whose parents are all hidden becomes a root. */
export function withoutNodes(tree: Tree, hide: (id: string) => boolean): Tree {
  const kept = (ids: string[]) => ids.filter((id) => !hide(id))
  const nodes = new Map([...tree.nodes].filter(([id]) => !hide(id)))
  const parents = new Map<string, string[]>()
  const children = new Map<string, string[]>()
  for (const [id, ups] of tree.parents) {
    if (nodes.has(id) && kept(ups).length) parents.set(id, kept(ups))
  }
  for (const [id, downs] of tree.children) {
    if (nodes.has(id) && kept(downs).length) children.set(id, kept(downs))
  }
  const roots = [...nodes.keys()].filter((id) => !parents.has(id))
  roots.sort((a, b) => labelOf(tree, a).localeCompare(labelOf(tree, b)))
  return { roots, children, parents, nodes }
}
