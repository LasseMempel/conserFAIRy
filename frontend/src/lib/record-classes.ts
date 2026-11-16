import type { PinnedClassForm, ProjectDetailOut } from "@/api/app/types.gen"
import { pickLang } from "@/lib/lang"

type Pinned = Pick<ProjectDetailOut, "pinned_profile">

/** The class forms of the pinned form a record can start with, default first (WP-135 D14); none while nothing is pinned. */
export function classForms(project: Pinned): PinnedClassForm[] {
  return project.pinned_profile?.class_forms ?? []
}

/** The class form a "New …" route names by its word; no word = the default class form. */
export function formByWord(project: Pinned, word: string | undefined): PinnedClassForm | undefined {
  const forms = classForms(project)
  return word === undefined ? forms[0] : forms.find((form) => form.word === word)
}

/** The class form of a record's class (`RecordOut.type`). */
export function formOfType(project: Pinned, type: string | undefined): PinnedClassForm | undefined {
  return classForms(project).find((form) => form.uri === type)
}

/** The plain name of a class form in the UI language (the class label in the data model, else its word). */
export function classLabel(form: PinnedClassForm, lang: string): string {
  return pickLang(form.label, lang)?.text ?? form.word
}

/** The route of "New …": `records/new/<word>` for a class form, `records/new` for the default one. */
export function newRecordPath(slug: string, word?: string): string {
  return word ? `/p/${slug}/records/new/${encodeURIComponent(word)}` : `/p/${slug}/records/new`
}
