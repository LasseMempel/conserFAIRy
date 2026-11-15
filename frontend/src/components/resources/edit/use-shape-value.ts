import { useState } from "react"
import type { Target } from "@/components/resources/edit/entry-form"
import { refIds, TERM_ROOTS } from "@/lib/value-types"

export type Entry = { type: string; data: Record<string, unknown> }

export function entryOf(target: Target): Entry {
  return "resource" in target ? target.resource : { type: target.type, data: target.values ?? {} }
}

function versionOf(target: Target): string | null {
  return "resource" in target ? target.resource.updated_at : null
}

/** A stored term root ("any term") is kept on save, so an imported `skos:Concept` range does not turn into `crm:E55_Type`. */
export function rootIn(value: unknown): string | undefined {
  return refIds(value).find((id) => TERM_ROOTS.includes(id))
}

export function withoutKey(data: Record<string, unknown>, key: string, value: unknown[]): Record<string, unknown> {
  const { [key]: _dropped, ...rest } = data
  void _dropped
  return value.length ? { ...rest, [key]: value } : rest
}

/**
 * The value of a shaped form's own header input (the value type of a property, the term mark of a class), read from the entry: it
 * follows a newer stored version while unchanged, counts as `changed` for a stored entry, and `reload` takes it from newer data.
 */
export function useShapeValue<V>(target: Target, read: (entry: Entry) => V) {
  const entry = entryOf(target)
  const [initial, setInitial] = useState(() => read(entry))
  const [value, setValue] = useState(initial)
  const changed = "resource" in target && JSON.stringify(value) !== JSON.stringify(initial)
  const [seen, setSeen] = useState(versionOf(target))
  if (versionOf(target) !== seen) {
    setSeen(versionOf(target))
    if (!changed) {
      setInitial(read(entry))
      setValue(read(entry))
    }
  }
  const reload = (stored: { data: Record<string, unknown> }) => {
    const next = read({ type: entry.type, data: stored.data })
    setInitial(next)
    setValue(next)
  }
  return { entry, value, setValue, changed, reload }
}
