import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import type { PanelGroup } from "@/components/graph/graph-panel"
import { useRecordsByClass } from "@/hooks/use-records"
import { entryKey, type GraphFilter, type Target } from "@/lib/entry-graph"
import { classForms, classLabel } from "@/lib/record-classes"
import { recordTitle } from "@/lib/records"

/** A set with `value` added or taken out. */
const flip = (set: ReadonlySet<string>, value: string) => {
  const next = new Set(set)
  if (!next.delete(value)) next.add(value)
  return next
}

/**
 * The side panel of the documentation graph (WP-235 Task 3): one group per class form of the pinned form with its count, its
 * records loaded when it is opened or hidden; the eye toggle hides a class's records, the switch hides terms and web addresses
 * (shown at first, D3). Local state like the focus: never stored (D4). `go`: selects a record in the graph.
 */
export function useRecordPanel(project: ProjectDetailOut, go: (target: Target) => void) {
  const { t, i18n } = useTranslation()
  const forms = classForms(project)
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set())
  const [terms, setTerms] = useState(true)
  const loaded = useMemo(() => new Set([...opened, ...hidden]), [opened, hidden])
  const lists = useRecordsByClass(
    project.slug,
    forms.map((form) => form.uri),
    loaded
  )
  const groups: PanelGroup[] = forms.map((form, i) => ({
    id: form.uri,
    label: classLabel(form, i18n.language),
    count: lists[i].count,
    items: lists[i].records?.map((record) => ({
      id: entryKey(project.slug, record.id),
      label: recordTitle(record, t),
    })),
    onOpen: () => setOpened((set) => new Set(set).add(form.uri)),
    hidden: hidden.has(form.uri),
    onToggleHidden: () => setHidden((set) => flip(set, form.uri)),
  }))
  // Node ids hold no spaces (`slug:local_id`), so the joined ids keep the filter stable between renders.
  const hiddenIds = groups
    .flatMap((group) => (group.hidden ? (group.items ?? []).map((item) => item.id) : []))
    .join(" ")
  const filter: GraphFilter = useMemo(
    () => ({ hidden: new Set(hiddenIds ? hiddenIds.split(" ") : []), terms }),
    [hiddenIds, terms]
  )
  const pick = (id: string) => {
    const item = groups.flatMap((group) => group.items ?? []).find((one) => one.id === id)
    if (item) go({ slug: project.slug, localId: id.slice(project.slug.length + 1), label: item.label })
  }
  return { groups, filter, terms, setTerms, pick, filterKey: `${hiddenIds}:${terms}` }
}
