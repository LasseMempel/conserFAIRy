import type { ProjectOut, ResourceOut } from "@/api/app/types.gen"
import { canEdit, canManage } from "@/lib/roles"

const ABSOLUTE = /^[a-z][a-z0-9+.-]*:/i

/** Kept original URIs are stored as the local id (ADR-0020); minted ones are notations. */
export function isAbsoluteId(localId: string | null | undefined): boolean {
  return Boolean(localId && ABSOLUTE.test(localId))
}

/** `skos:notation`: imported value if present, else the minted local id (derived, ADR-0011). */
export function notationOf(resource: Pick<ResourceOut, "local_id" | "data">): string {
  const stored = resource.data.notation
  if (typeof stored === "string" && stored) return stored
  return isAbsoluteId(resource.local_id) ? "" : (resource.local_id ?? "")
}

/** An entry outside the project's namespace is foreign: read-only, shown with a badge (ADR-0032 § 2). The same rule as the
 * server's `UriBuilder.is_own` (WP-206 D1). */
export function isForeign(project: Pick<ProjectOut, "effective_namespace">, localId: string | null): boolean {
  return isAbsoluteId(localId) && !(localId as string).startsWith(project.effective_namespace)
}

/** The plain word for an entry of a type, for "New …" buttons and titles. */
export function kindOf(type: string): "term" | "class" | "property" {
  if (type === "skos:Concept") return "term"
  return type === "owl:Class" ? "class" : "property"
}

/** Who may write entries (`localId` null: a new one): editors and owners of a project that is not fixed; never foreign entries. */
export function mayEditResource(
  project: Pick<ProjectOut, "role" | "origin" | "effective_namespace">,
  localId: string | null
): boolean {
  return canEdit(project) && project.origin !== "frozen" && !isForeign(project, localId)
}

/** Who may write the description of the whole vocabulary or data model: owners (WP-040 D1) of a project that is not fixed. */
export function mayEditHeader(project: Pick<ProjectOut, "role" | "origin">): boolean {
  return canManage(project) && project.origin !== "frozen"
}
