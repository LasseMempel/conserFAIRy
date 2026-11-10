import { useState } from "react"

let next = 0

function fit(keys: number[], length: number): number[] {
  if (keys.length > length) return keys.slice(0, length)
  const added = Array.from({ length: length - keys.length }, () => next++)
  return [...keys, ...added]
}

/**
 * Stable React keys for the entries of a repeating step, so removing a middle entry does not hand its widget state (an open picker,
 * a chosen reference mode) to its neighbour. Keys follow add/remove; when the list changes from outside (merge, draft restore),
 * missing keys are added and surplus ones dropped.
 */
export function useItemKeys(length: number) {
  const [keys, setKeys] = useState<number[]>(() => fit([], length))
  let current = keys
  if (keys.length !== length) {
    current = fit(keys, length)
    setKeys(current) // adjusting state while rendering (React's "derive from props" pattern), no effect needed
  }
  return { keys: current, removed: (index: number) => setKeys((k) => k.filter((_, i) => i !== index)) }
}
