import type { ReleaseRef } from "@/api/app/types.gen"
import type { FormBase } from "@/hooks/use-profile"
import type { FormVersion, Kind } from "@/hooks/use-projects"
import { COMMON_LICENSES, isLicense } from "@/lib/licenses"
import { isValidSlug, slugFromTitle } from "@/lib/slug"

export type Lang = "de" | "en"
/** The "new project" form before it is sent (ADR-0020 mode `new`). */
export type ProjectDraft = {
  kind: Kind
  title: Record<Lang, string>
  slug: string
  slugEdited: boolean
  visibility: "private" | "public"
  /** Segment of one of the caller's organisations; "" = personal (WP-185). */
  organisation: string
  namespace: string
  /** The project's web address; asked only when the prefix ends with ":" (no address follows from it, WP-224 D1). */
  uri: string
  form: FormVersion | null
  base: FormBase | null
  license: string
  /** Data models: start empty or build on a published version of another one (WP-119). */
  start: "empty" | "build"
  buildsOn: ReleaseRef | null
}
export const EMPTY_DRAFT: ProjectDraft = {
  kind: "documentation",
  title: { de: "", en: "" },
  slug: "",
  slugEdited: false,
  visibility: "private",
  organisation: "",
  namespace: "",
  uri: "",
  form: null,
  base: null,
  license: COMMON_LICENSES[0],
  start: "empty",
  buildsOn: null,
}

/** A prefix ending with ":" (`tag:example.org,2026:`) gives no project address, so the person types one (WP-224). */
export function needsProjectUri(draft: ProjectDraft): boolean {
  return draft.namespace.trim().endsWith(":")
}

/** The create request of a draft: trimmed titles, and only the fields of its kind. */
export function projectBody(draft: ProjectDraft) {
  const title = Object.fromEntries(
    Object.entries(draft.title)
      .map(([lang, text]) => [lang, text.trim()])
      .filter(([, text]) => text)
  )
  const form = draft.kind === "documentation" && draft.form ? draft.form : undefined
  const profile = draft.kind === "profile"
  const building = draft.kind === "ontology" && draft.start === "build" && draft.buildsOn
  return {
    kind: draft.kind,
    slug: draft.slug,
    title,
    visibility: draft.visibility,
    organisation: draft.organisation || undefined,
    namespace: draft.namespace.trim() || undefined,
    uri: needsProjectUri(draft) ? draft.uri.trim() || undefined : undefined,
    form,
    base: profile && draft.base ? draft.base : undefined,
    license: profile ? draft.license : undefined,
    builds_on: building ? [building] : undefined,
  }
}

/** The draft with one title language changed; the short name follows the title (UI language first) until it is edited. */
export function withTitle(draft: ProjectDraft, which: Lang, text: string, lang: Lang): ProjectDraft {
  const title = { ...draft.title, [which]: text }
  return { ...draft, title, slug: draft.slugEdited ? draft.slug : slugFromTitle(title[lang] || title.de || title.en) }
}

export function hasTitle(draft: ProjectDraft): boolean {
  return Boolean(draft.title.de.trim() || draft.title.en.trim())
}

/** Whether the draft can be sent: a valid short name and a title; a form needs its data model and license, building on a data
 * model needs the version to build on, a prefix ending with ":" the project's web address. */
export function isReady(draft: ProjectDraft): boolean {
  const profile = draft.kind === "profile"
  const building = draft.kind === "ontology" && draft.start === "build"
  return (
    isValidSlug(draft.slug) &&
    hasTitle(draft) &&
    (!profile || (Boolean(draft.base) && isLicense(draft.license))) &&
    (!building || Boolean(draft.buildsOn)) &&
    (!needsProjectUri(draft) || Boolean(draft.uri.trim()))
  )
}
