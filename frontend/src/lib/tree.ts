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
