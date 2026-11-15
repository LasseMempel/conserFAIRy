import type { ProjectOut } from "@/api/app/types.gen"

/** This instance's recommended form, by its web address (`VITE_RECOMMENDED_FORM`); copies have their own address and never match. */
export const RECOMMENDED_FORM = import.meta.env.VITE_RECOMMENDED_FORM ?? ""

/** The recommended form first (the most recently imported one if there are several), then public forms, then the rest. */
export function formOrder(profiles: ProjectOut[], recommended: string = RECOMMENDED_FORM): ProjectOut[] {
  const rank = (p: ProjectOut) =>
    recommended && p.effective_uri === recommended ? 0 : p.visibility === "public" ? 1 : 2
  return [...profiles].sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at))
}
