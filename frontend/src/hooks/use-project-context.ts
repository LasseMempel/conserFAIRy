import { useOutletContext } from "react-router-dom"
import type { ProjectDetailOut } from "@/api/app/types.gen"

/** The project loaded by `ProjectLayout`, for its tab pages. */
export function useProjectContext(): ProjectDetailOut {
  return useOutletContext<{ project: ProjectDetailOut }>().project
}
