import { useState } from "react"
import { useDirtyEntry } from "@/hooks/use-dirty-entry"
import { OBJECT_PROPERTY } from "@/hooks/use-resources"
import { useSelectedItem } from "@/hooks/use-selected-item"

/** A request to focus the graph on a class; a new object for every request, so choosing the same class again focuses it again. */
export type FocusRequest = { id: string }

/**
 * What the class and property pages share (WP-129): the selection (`?item=`) of table, graph and detail panel; `pick` selects from the
 * table and asks the graph to focus on it (`focus`); "New relation" from the graph and "Add property" on a class start a property
 * form with domain (and range) filled in (`newProperty`; a reload starts it empty); the entry with unsaved changes (`dirty`), from
 * which no graph connection starts (WP-118).
 */
export function useOntologyView() {
  const [selected, select, creating, create] = useSelectedItem()
  const [relation, setRelation] = useState<Record<string, unknown> | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)
  const { dirty, setDirty } = useDirtyEntry()
  const writing = creating?.type === OBJECT_PROPERTY && relation ? { ...creating, values: relation } : creating
  const newProperty = (values: Record<string, unknown>) => {
    setRelation(values)
    create({ type: OBJECT_PROPERTY, parent: null })
  }
  const pick = (id: string) => {
    select(id)
    setFocus({ id })
  }
  return { selected, select, pick, focus, creating: writing, create, newProperty, dirty, setDirty }
}

export type OntologyView = ReturnType<typeof useOntologyView>
