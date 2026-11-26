import type { ProjectOwner, ReleaseClassOut, ReleaseRef, TreeNode } from "@/api/app/types.gen"
import type { ElementKind } from "@/hooks/use-reuse"
import { pickLang, type LangMap } from "@/lib/lang"
import { buildTree, labelOf, type Tree } from "@/lib/tree"

/** The registry fields "Based on" renders (task 5), and what they point to. */
export const BASED_ON_KINDS: Record<string, ElementKind> = { subClassOf: "class", subPropertyOf: "property" }

/** A data model "Based on" picks from (WP-159 D1): this one (`release` null, its live entries) or a published version of a
 * readable one; `builtOn` when this data model already builds on that version. `owners`: of a personal one (WP-211). */
export type BasedOnModel = {
  key: string
  release: ReleaseRef | null
  title: LangMap
  organisation: LangMap | null
  owners: ProjectOwner[]
  builtOn: boolean
}

/** A model with its classes or properties: the tree holds only the model's own entries (D3); `entries` the release rows by URI
 * (definitions and parents; empty for this data model, whose tree comes from the project). */
export type LoadedModel = { model: BasedOnModel; tree: Tree; entries: Map<string, ReleaseClassOut> }

/** A search hit: an entry of one model. */
export type BasedOnHit = { model: BasedOnModel; id: string }

/** An entry's outside parent, as the note of a top-level entry names it ("a kind of <label> (<model>)"). */
export type OutsideParent = { label: string; model: BasedOnModel }

const trees = new WeakMap<ReleaseClassOut[], Map<string, Tree>>()

/** The tree of one release's entries: a parent inside the release puts the entry below it (under each, for several), an entry
 * whose parents all lie outside is a top-level entry. Built once per response and language. */
export function releaseTree(entries: ReleaseClassOut[], lang: string): Tree {
  const byLang = trees.get(entries) ?? new Map<string, Tree>()
  trees.set(entries, byLang)
  const cached = byLang.get(lang)
  if (cached) return cached
  const inside = new Set(entries.map((e) => e.uri))
  const rows = entries.flatMap((entry): TreeNode[] => {
    const label = pickLang(entry.label, lang)?.text ?? localName(entry.uri)
    const parents = entry.parents.filter((uri) => inside.has(uri) && uri !== entry.uri)
    const row = { local_id: entry.uri, label, status: "active" }
    return parents.length ? parents.map((parent) => ({ ...row, parent })) : [{ ...row, parent: null }]
  })
  const tree = buildTree(rows)
  byLang.set(lang, tree)
  return tree
}

/** The last segment of an address, for an entry without a name. */
function localName(uri: string): string {
  return uri.split(/[#/]/).filter(Boolean).at(-1) ?? uri
}

/** Up to `limit` entries of all models whose name or definition contains `query` (case-insensitive), in the models' order. */
export function searchModels(models: LoadedModel[], query: string, lang: string, limit = 50): BasedOnHit[] {
  const needle = query.trim().toLocaleLowerCase(lang)
  if (!needle) return []
  const hits: BasedOnHit[] = []
  for (const { model, tree, entries } of models) {
    for (const id of tree.nodes.keys()) {
      const definition = pickLang(entries.get(id)?.definition, lang)?.text ?? ""
      if (`${labelOf(tree, id)} ${definition}`.toLocaleLowerCase(lang).includes(needle)) hits.push({ model, id })
      if (hits.length === limit) return hits
    }
  }
  return hits
}

/** The parents of a top-level entry that lie in another listed model; unknown addresses are left out. */
export function outsideParents(models: LoadedModel[], loaded: LoadedModel, id: string): OutsideParent[] {
  if (loaded.tree.parents.has(id)) return []
  return (loaded.entries.get(id)?.parents ?? []).flatMap((uri) => {
    const other = models.find((m) => m !== loaded && m.tree.nodes.has(uri))
    return other ? [{ label: labelOf(other.tree, uri), model: other.model }] : []
  })
}
