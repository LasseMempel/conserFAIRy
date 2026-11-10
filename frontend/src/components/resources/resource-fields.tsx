import type { PropertyOut } from "@/api/app/types.gen"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"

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

/** All stored values of a resource, labelled by the property registry (ADR-0012). */
export function ResourceFields({ data, properties, refs }: { data: Record<string, unknown>; properties: PropertyOut[]; refs: RefHandler }) {
  return (
    <div className="grid gap-4">
      {groupFields(data, properties).map((group) => (
        <section key={group.name} className="grid gap-1">
          {group.name && <h3 className="text-xs font-medium uppercase text-muted-foreground">{group.name}</h3>}
          <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-3 gap-y-1 text-sm">
            {group.entries.map(({ key, value, property }) => (
              <div key={key} className="contents">
                <dt className="font-medium" title={property?.iri}>{key}</dt>
                <dd className="min-w-0"><PropertyValue value={value} refs={refs} /></dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
