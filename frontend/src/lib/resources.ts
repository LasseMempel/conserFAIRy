import type { ProjectOut, ResourceOut } from "@/api/app/types.gen"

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

/** Imported elements of a `reused` ontology keep their URI and are read-only (ADR-0020); shown with a badge. */
export function isForeign(project: Pick<ProjectOut, "origin">, localId: string | null): boolean {
  return project.origin === "reused" && isAbsoluteId(localId)
}
