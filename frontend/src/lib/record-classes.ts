import type { PinnedClassForm, ProjectDetailOut } from "@/api/app/types.gen"
import { localName } from "@/lib/class-forms"
import { pickLang } from "@/lib/lang"

type Pinned = Pick<ProjectDetailOut, "pinned_profile">

/** The class forms of the pinned form a record can start with, default first (WP-135 D14); none while nothing is pinned. */
export function classForms(project: Pinned): PinnedClassForm[] {
  return project.pinned_profile?.class_forms ?? []
}

/**
 * The class form a "New …" route names by its class IRI (`?class=`); none = the default class form. The IRI is only matched
 * against the pinned class forms, never rendered or fetched (ADR-0018).
 */
export function formByClass(project: Pinned, cls: string | null): PinnedClassForm | undefined {
  const forms = classForms(project)
  return cls === null ? forms[0] : forms.find((form) => form.uri === cls)
}

/** The class form of a record's class (`RecordOut.type`). */
export function formOfType(project: Pinned, type: string | undefined): PinnedClassForm | undefined {
  return classForms(project).find((form) => form.uri === type)
}

/** The plain name of a class form in the UI language (the class label in the data model, else the class's local name). */
export function classLabel(form: PinnedClassForm, lang: string): string {
  return pickLang(form.label, lang)?.text || localName(form.uri)
}

/** The route of "New …": `records/new?class=<IRI>` for a class form (more `params` appended), `records/new` for the default one. */
export function newRecordPath(slug: string, cls?: string, params: Record<string, string> = {}): string {
  const query = new URLSearchParams({ ...(cls ? { class: cls } : {}), ...params }).toString()
  return `/p/${slug}/records/new${query ? `?${query}` : ""}`
}
