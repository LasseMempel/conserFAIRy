import type { Kind } from "@/hooks/use-projects"

/** Tab ids of the project page; each has a child route `/p/:slug/<id>` (overview is the index route). */
export type TabId = "overview" | "concepts" | "scheme" | "classes" | "properties" | "releases" | "members"

/** Tabs per project kind, in order. WP-022/024 add the profile editor and records. */
export const TABS_BY_KIND: Record<Kind, TabId[]> = {
  vocabulary: ["overview", "concepts", "scheme", "releases", "members"],
  ontology: ["overview", "classes", "properties", "releases", "members"],
  profile: ["overview", "releases", "members"],
  documentation: ["overview", "releases", "members"],
}

export function tabPath(slug: string, tab: TabId): string {
  return tab === "overview" ? `/p/${slug}` : `/p/${slug}/${tab}`
}
