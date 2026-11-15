import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { useChangeResource, type Change } from "@/hooks/use-resources"
import { movedChange } from "@/lib/move"
import { relationWith, relationWithout, type GraphEdge, type GraphNode, type RelationEnd } from "@/lib/ontology-graph"
import { mayEditResource } from "@/lib/resources"
import { descendantsOf, type Tree } from "@/lib/tree"

/** Two classes the user connected in the graph; the menu then asks what the connection means (D1). */
export type Connection = { source: GraphNode; target: GraphNode }

/** The value a domain, range or superclass gets for a graph node: its code, or the web address of a class outside the project. */
export function refOf(node: GraphNode): { ref: string } | { uri: string } {
  return node.foreign && node.uri ? { uri: node.uri } : { ref: node.id }
}

/**
 * Writes from the class graph (WP-118), each an ordinary change of the current entry with its `updated_at` (ADR-0024). Editors of a
 * project that is not fixed connect from their own classes only (never imported ones of a reused project, nor the class whose edit form
 * has unsaved changes: `blocked`) to any class, also one outside the project; they remove edges held by their own classes or properties.
 */
export function useGraphEdit(project: ProjectOut, tree: Tree, blocked: string | null) {
  const { t } = useTranslation()
  const mutation = useChangeResource(project.slug)
  const [notice, setNotice] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const editable = mayEditResource(project, null)
  const free = (id: string | null): id is string =>
    editable && id !== null && id !== blocked && mayEditResource(project, id) && !mutation.isPending
  const owner = (edge: GraphEdge) => (edge.kind === "kindOf" ? edge.source : edge.property)
  const save = (localId: string, change: Change, done: string) => {
    setNotice(null)
    setRefusal(null)
    mutation.mutateAsync({ localId, change }).then(
      () => setNotice(done),
      () => {}
    )
  }
  /** "A is a kind of B": B joins A's superclasses. A cycle is refused here before any request; the server still checks. */
  const kindOf = ({ source, target }: Connection) => {
    if (target.id === source.id || descendantsOf(tree, source.id).has(target.id)) {
      setNotice(null)
      setRefusal(t("errors.resource.cycle", { label: source.label }))
      return
    }
    const external = target.foreign && target.uri !== null
    save(
      source.id,
      movedChange({ from: null, to: external ? target.uri : target.id, replace: false, external }),
      t("ontology.graph.connected", { label: source.label, parent: target.label })
    )
  }
  /** "Use an existing relation" (WP-132 D3): the two classes join the property's "applies to" and "value" lists. */
  const relate = ({ source, target }: Connection, property: { id: string; label: string }) => {
    save(
      property.id,
      (current) => relationWith(tree, current.data, refOf(source), refOf(target)),
      t("ontology.graph.related", { label: property.label, source: source.label, target: target.label })
    )
  }
  /** Removes a superclass from the class, or one end of a relation from its property (`end`: the one the user chose, D3). */
  const remove = (edge: GraphEdge, end?: RelationEnd) => {
    const localId = owner(edge)
    if (!localId) return
    const change: Change =
      edge.kind === "kindOf"
        ? movedChange({ from: edge.target, to: null, replace: false })
        : (current) => relationWithout(tree, current.data, edge.source, edge.target, end)
    save(localId, change, t("ontology.graph.removed"))
  }
  return {
    mutation,
    notice,
    refusal,
    kindOf,
    relate,
    remove,
    editable,
    /** Own classes start a connection (D1). */
    canStart: (node: GraphNode) => !node.foreign && free(node.id),
    /** Any class of the project ends one, and a class outside it when its web address is known. */
    canEnd: (node: GraphNode) => editable && (!node.foreign || node.uri !== null),
    canRemove: (edge: GraphEdge) => free(owner(edge)),
    /** Relations an existing connection may be added to: the user's own ones. */
    canRelate: (propertyId: string) => free(propertyId),
  }
}
