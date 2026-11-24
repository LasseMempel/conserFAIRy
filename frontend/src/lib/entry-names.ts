import { localName } from "@/lib/class-forms"
import { withoutCode } from "@/lib/forms-draft"
import { pickLang, type LangMap } from "@/lib/lang"
import { targetsOf, type Target } from "@/lib/ontology-relations"
import { isAbsoluteId } from "@/lib/resources"

/** Where a named parent lives (WP-129): `own` an entry of the project (also a taken copy), `builtOn` an element of a data model the
 * project builds on, `outside` anything else (shown with an "outside" badge; its address only in the technical details). */
export type NamePlace = "own" | "builtOn" | "outside"

/** A parent ("is a kind of", "based on") in plain words; `id` opens it when it is `own`. */
export type EntryName = { id: string; label: string; place: NamePlace }

/** What the names are read from: labels of the project's entries by code (or kept URI), labels of built-on elements by URI. */
export type NameSources = {
  own: (id: string) => string | null
  builtOn: (uri: string) => LangMap | null
  lang: string
}

/** An entry's label in plain words: an entry kept under a foreign address (a class taken from CRM) loses its code, "E22 Human-Made
 * Object" → "Human-Made Object" (ADR-0023); own labels stay as written. */
export function plainLabel(id: string, label: string): string {
  return isAbsoluteId(id) ? withoutCode(label) : label
}

/** The label of an entry in the UI language in plain words (`plainLabel`); without one, its code, or for a foreign address its local
 * name without the code (never the address). */
export function entryLabel(id: string, label: LangMap | undefined, lang: string): string {
  const text = pickLang(label, lang)?.text
  if (text) return plainLabel(id, text)
  return isAbsoluteId(id) ? withoutCode(localName(id)) : id
}

/** One `{ref}`/`{uri}` value in plain words: never a code or an address (ADR-0023), at worst the local name without its code. */
export function nameOf({ ref, uri }: Target, sources: NameSources): EntryName {
  const id = ref ?? uri ?? ""
  const own = sources.own(id)
  if (own !== null) return { id, label: plainLabel(id, own), place: "own" }
  const label = uri ? sources.builtOn(uri) : null
  const text = label ? pickLang(label, sources.lang)?.text : null
  if (text) return { id, label: withoutCode(text), place: "builtOn" }
  return { id, label: withoutCode(localName(id)), place: "outside" }
}

/** The `{ref}`/`{uri}` values of a hierarchy field (`subClassOf`, `subPropertyOf`), stored as one value or a list. */
export const parentTargets = (value: unknown): Target[] =>
  targetsOf(Array.isArray(value) ? value : value ? [value] : [])

/** Every parent a hierarchy field names, own and foreign, in plain words. */
export function namesOf(value: unknown, sources: NameSources): EntryName[] {
  return parentTargets(value).map((target) => nameOf(target, sources))
}

/** The names joined, for search and sort. */
export const namesText = (names: EntryName[]) => names.map((name) => name.label).join(", ")
