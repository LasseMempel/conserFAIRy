import { useState } from "react"
import { useTranslation } from "react-i18next"
import { SearchBox } from "@/components/graph/graph-search"
import { useRecordSearch } from "@/hooks/use-records"
import type { Target } from "@/lib/entry-graph"
import { recordTitle } from "@/lib/records"

/** The search above the documentation graph (WP-231 Task 3): any record of the project by name or code, not only the drawn ones;
 * a pick moves the focus to it. */
export function RecordSearch({ slug, onPick }: { slug: string; onPick: (target: Target) => void }) {
  const { t } = useTranslation()
  const [text, setText] = useState("")
  const search = useRecordSearch(slug, text)
  const hits = search.data?.items.map((record) => ({ id: record.id, label: recordTitle(record, t) }))
  const pick = (id: string) => {
    const hit = hits?.find((h) => h.id === id)
    if (hit) onPick({ slug, localId: hit.id, label: hit.label })
  }
  return <SearchBox query={text} onQuery={setText} hits={hits} onPick={pick} />
}
