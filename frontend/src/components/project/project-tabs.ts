import type { Kind } from "@/hooks/use-projects"

/** Tab ids of the project page; each has a child route `/p/:slug/<id>` (overview is the index route). */
export type TabId = "overview" | "releases"

/** Tabs per project kind, in order. WP-021/022/024 add the browsers, the profile editor and records. */
export const TABS_BY_KIND: Record<Kind, TabId[]> = {
  vocabulary: ["overview", "releases"],
  ontology: ["overview", "releases"],
  profile: ["overview", "releases"],
  documentation: ["overview", "releases"],
}

export function tabPath(slug: string, tab: TabId): string {
  return tab === "overview" ? `/p/${slug}` : `/p/${slug}/${tab}`
}
