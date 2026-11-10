import type { Kind } from "@/hooks/use-projects"

/** Tab ids of the project page; each has a child route `/p/:slug/<id>` (overview is the index route). */
export type TabId = "overview" | "concepts" | "scheme" | "classes" | "properties" | "records" | "releases" | "members"

/** Tabs per project kind, in order. WP-022 adds the profile editor. */
export const TABS_BY_KIND: Record<Kind, TabId[]> = {
  vocabulary: ["overview", "concepts", "scheme", "releases", "members"],
  ontology: ["overview", "classes", "properties", "releases", "members"],
  profile: ["overview", "releases", "members"],
  documentation: ["overview", "records", "releases", "members"],
}

export function tabPath(slug: string, tab: TabId): string {
  return tab === "overview" ? `/p/${slug}` : `/p/${slug}/${tab}`
}
