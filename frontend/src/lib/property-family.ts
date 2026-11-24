import type { ResourceOut } from "@/api/app/types.gen"
import { namesOf, parentTargets, type EntryName, type NameSources } from "@/lib/entry-names"
import { pickLang, type LangMap } from "@/lib/lang"

/** A property's place among the others (WP-129): what it is based on (`subPropertyOf`, own and foreign) and the own properties based
 * on it, both in plain words. */
export type PropertyFamily = { basedOn: EntryName[]; specific: string[] }

/** The family of every property in `properties`; `sources.own` names the project's properties. */
export function propertyFamilies(properties: ResourceOut[], sources: NameSources): Map<string, PropertyFamily> {
  const families = new Map<string, PropertyFamily>()
  const family = (id: string) => families.get(id) ?? families.set(id, { basedOn: [], specific: [] }).get(id)!
  for (const property of properties) {
    const id = property.local_id
    if (!id) continue
    family(id).basedOn = namesOf(property.data.subPropertyOf, sources)
    const label = pickLang(property.data.label as LangMap | undefined, sources.lang)?.text ?? id
    for (const parent of parentTargets(property.data.subPropertyOf)) {
      const parentId = parent.ref ?? parent.uri ?? ""
      if (parentId !== id) family(parentId).specific.push(label)
    }
  }
  return families
}
