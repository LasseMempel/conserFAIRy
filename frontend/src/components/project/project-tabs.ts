import type { Kind } from "@/hooks/use-projects"

/** Tab ids of the project page; each has a child route `/p/:slug/<id>`. */
export type TabId =
  | "overview"
  | "form"
  | "concepts"
  | "scheme"
  | "header"
  | "classes"
  | "properties"
  | "records"
  | "releases"
  | "members"

/** Tabs per project kind, in order; the first tab is the project's start page (documentation opens on its records). */
export const TABS_BY_KIND: Record<Kind, TabId[]> = {
  documentation: ["records", "overview", "releases", "members"],
  profile: ["overview", "form", "releases", "members"],
  vocabulary: ["overview", "concepts", "scheme", "releases", "members"],
  ontology: ["overview", "classes", "properties", "header", "releases", "members"],
}

/** The overview is the index route except for documentation, whose index opens the records. */
export function tabPath(slug: string, tab: TabId, kind?: string): string {
  if (tab === "overview" && kind !== "documentation") return `/p/${slug}`
  return `/p/${slug}/${tab}`
}
