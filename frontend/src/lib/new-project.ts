import type { ReleaseRef } from "@/api/app/types.gen"
import type { FormBase } from "@/hooks/use-profile"
import type { FormVersion, Kind } from "@/hooks/use-projects"
import { COMMON_LICENSES } from "@/lib/licenses"

export type Lang = "de" | "en"
/** The "new project" form before it is sent (ADR-0020 mode `new`). */
export type ProjectDraft = {
  kind: Kind
  title: Record<Lang, string>
  slug: string
  slugEdited: boolean
  visibility: "private" | "public"
  namespace: string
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
  namespace: "",
  form: null,
  base: null,
  license: COMMON_LICENSES[0],
  start: "empty",
  buildsOn: null,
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
    namespace: draft.namespace.trim() || undefined,
    form,
    base: profile && draft.base ? draft.base : undefined,
    license: profile ? draft.license : undefined,
    builds_on: building ? [building] : undefined,
  }
}
