import type { ReactNode } from "react"
import type { PropertyOut } from "@/api/app/types.gen"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { TechnicalDetails, type TechnicalRow } from "@/components/technical-details"
import { usePropertyLabel } from "@/hooks/use-property-label"

type Entry = { key: string; value: unknown; property?: PropertyOut }
type Group = { name: string; entries: Entry[] }

/** Stored keys in registry order, grouped by namespace group; keys the registry does not know come last under their raw name. */
function groupFields(data: Record<string, unknown>, properties: PropertyOut[]): Group[] {
  const groups = new Map<string, Group>()
  const add = (name: string, entry: Entry) => {
    if (!groups.has(name)) groups.set(name, { name, entries: [] })
    groups.get(name)!.entries.push(entry)
  }
  const known = new Set(properties.map((property) => property.name))
  for (const property of properties) {
    if (property.name in data) add(property.group, { key: property.name, value: data[property.name], property })
  }
  for (const [key, value] of Object.entries(data)) if (!known.has(key)) add("", { key, value })
  return [...groups.values()]
}

type FieldsProps = {
  data: Record<string, unknown>
  properties: PropertyOut[]
  refs: RefHandler
  technicalOnly?: string[]
  technicalRows?: TechnicalRow[]
  technicalExtra?: ReactNode
}

/**
 * All stored values of a resource, with the plain labels of the edit form; property names and IRIs in "Technical details" (D1).
 * `technicalOnly`: values shown only there (text as it is, e.g. the prose version note of an imported data model, WP-120 D3);
 * `technicalRows`: more rows for the panel (e.g. the OWL type and range address of a property, WP-124); `technicalExtra`: content
 * below them (the entry's RDF, WP-212).
 */
export function ResourceFields({
  data,
  properties,
  refs,
  technicalOnly = [],
  technicalRows = [],
  technicalExtra,
}: FieldsProps) {
  const label = usePropertyLabel()
  const groups = groupFields(
    Object.fromEntries(Object.entries(data).filter(([key]) => !technicalOnly.includes(key))),
    properties
  )
  const notes = technicalOnly
    .filter((key) => typeof data[key] === "string")
    .map((key) => ({ label: label(key), value: data[key] as string }))
  const technical = [
    ...technicalRows,
    ...notes,
    ...groups
      .flatMap((group) => group.entries)
      .filter((entry) => entry.property)
      .map(({ key, property }) => ({ label: label(key), value: `${key} · ${property!.iri}`, mono: true })),
  ]
  return (
    <div className="grid gap-4">
      {groups.map((group) => (
        <section key={group.name} className="grid gap-1">
          {group.name && <h3 className="text-xs font-medium text-muted-foreground uppercase">{group.name}</h3>}
          <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-3 gap-y-1 text-sm">
            {group.entries.map(({ key, value, property }) => (
              <div key={key} className="contents">
                <dt className="font-medium">{property ? label(key) : key}</dt>
                <dd className="min-w-0">
                  <PropertyValue value={value} refs={refs} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <TechnicalDetails rows={technical}>{technicalExtra}</TechnicalDetails>
    </div>
  )
}
