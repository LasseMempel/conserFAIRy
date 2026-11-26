import { useState } from "react"
import { readView, writeView, type ViewKind, type ViewOf } from "@/lib/view-preference"

/** The view of a browser (concepts: table | tree, data model: graph | table), remembered per project in the browser. */
export function useView<K extends ViewKind>(kind: K, slug: string): [ViewOf<K>, (view: ViewOf<K>) => void] {
  const [view, setView] = useState<ViewOf<K>>(() => readView(kind, slug))
  const choose = (next: ViewOf<K>) => {
    setView(next)
    writeView(kind, slug, next)
  }
  return [view, choose]
}
