import type { ProjectOut } from "@/api/app/types.gen"

/**
 * Which actions the UI offers for the caller's role (domain model § Roles and permissions). This only hides buttons;
 * the backend (core/permissions.py) decides every request.
 */
export function canManage(project: Pick<ProjectOut, "role">): boolean {
  return project.role === "owner"
}
