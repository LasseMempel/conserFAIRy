import type { ConceptRefOut } from "@/api/app/types.gen"
import type { PickedConcept } from "@/components/vocabulary-picker/types"
import { pickLang } from "@/lib/lang"

/** A ConceptRef as a stored value: URI plus label snapshot (ADR-0008). */
export function toValue(ref: ConceptRefOut): PickedConcept {
  return { uri: ref.uri, label: ref.labels }
}

export function refLabel(ref: ConceptRefOut, lang: string): string {
  return pickLang(ref.labels, lang)?.text ?? ref.notation ?? ref.uri
}

/** `select: "leaf"` bindings only accept concepts without children. */
export function selectable(ref: ConceptRefOut, select: "leaf" | "any" | undefined): boolean {
  return select !== "leaf" || !ref.has_children
}
