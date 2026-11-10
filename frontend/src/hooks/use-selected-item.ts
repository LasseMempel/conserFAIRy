import { useSearchParams } from "react-router-dom"

/** The resource opened in the detail panel, kept in the URL (`?item=<local_id>`) so a reload or link reopens it. */
export function useSelectedItem(): [string | null, (localId: string | null) => void] {
  const [params, setParams] = useSearchParams()
  const select = (localId: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (localId) next.set("item", localId)
      else next.delete("item")
      return next
    })
  return [params.get("item"), select]
}
