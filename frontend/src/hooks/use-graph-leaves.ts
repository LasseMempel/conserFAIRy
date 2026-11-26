import { useTranslation } from "react-i18next"
import { capLeaves, entryLeaves, recordLeaves, type EntryNode, type Leaf } from "@/lib/entry-graph"
import { useProject } from "@/hooks/use-projects"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { useRecord, useRecordSchemas } from "@/hooks/use-records"
import { useRegistry, useResource } from "@/hooks/use-resources"

/**
 * The plain values of the selected node as leaves (D3): a record's from its read and its project's pinned form (the schemas the
 * record page loads), a term's, class's or property's from its entry read and the registry. At most `LEAF_CAP`; `more` counts the
 * rest (they open with the node's page). Nothing for an address.
 */
export function useGraphLeaves(node: EntryNode | undefined): { leaves: Leaf[]; more: number } {
  const { t, i18n } = useTranslation()
  const name = usePropertyLabel()
  const slug = node?.slug ?? ""
  const isRecord = node?.kind === "record"
  const record = useRecord(slug, isRecord ? (node.localId ?? undefined) : undefined)
  const pinned = useProject(slug, isRecord).data?.pinned_profile?.version
  const schemas = useRecordSchemas(slug, record.data ? pinned : undefined, record.data?.type)
  const entry = useResource(slug, !isRecord ? (node?.localId ?? null) : null)
  const registry = useRegistry(entry.data?.type ?? "", Boolean(entry.data))
  const lang = i18n.language.split("-")[0]
  const all =
    isRecord && record.data && schemas.data
      ? recordLeaves(record.data.data, schemas.data.ui, lang, (yes) => t(yes ? "recordForm.yes" : "recordForm.no"))
      : !isRecord && entry.data && registry.data
        ? entryLeaves(entry.data.data, registry.data, lang, name)
        : []
  return capLeaves(all)
}
