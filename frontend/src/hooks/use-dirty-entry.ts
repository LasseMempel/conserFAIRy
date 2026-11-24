import { useState } from "react"

/** The entry whose edit form has unsaved changes (`dirty`, reported by the detail panel through `setDirty`): a tree move or a graph
 * connection of it waits until the form closes (WP-033, WP-118). */
export function useDirtyEntry() {
  const [dirty, setDirtyId] = useState<string | null>(null)
  const setDirty = (localId: string, isDirty: boolean) =>
    setDirtyId((current) => (isDirty ? localId : current === localId ? null : current))
  return { dirty, setDirty }
}
