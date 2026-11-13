import { useTranslation } from "react-i18next"
import type { PropertyOut, ResourceOut } from "@/api/app/types.gen"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { Badge } from "@/components/ui/badge"
import { TableCell } from "@/components/ui/table"
import { LangText } from "@/components/values/lang-text"
import type { LangMap } from "@/lib/lang"
import { STATUS_COLUMN } from "@/lib/table-view"
import type { Tree } from "@/lib/tree"

type Props = { concept: ResourceOut; name: string; property?: PropertyOut; lang: string; tree?: Tree; refs: RefHandler }

/** A language map of one or several values per language, as one text per language (several joined, ADR-0012). */
function joined(value: unknown): LangMap | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  return Object.fromEntries(Object.entries(value).map(([tag, text]) => [tag, Array.isArray(text) ? text.join("; ") : String(text)]))
}

/** One cell of the concept table: language texts in `lang`, references by label, derived children from the tree, status. */
export function ConceptCell({ concept, name, property, lang, tree, refs }: Props) {
  const { t } = useTranslation()
  if (name === STATUS_COLUMN) {
    return (
      <TableCell>
        {concept.status === "deprecated" ? <Badge variant="destructive">{t("resources.deprecated")}</Badge> : t("resources.active")}
      </TableCell>
    )
  }
  if (property?.lang) {
    return <TableCell className="max-w-md truncate"><LangText value={joined(concept.data[name])} lang={lang} /></TableCell>
  }
  const value = name === "narrower" ? (tree?.children.get(concept.local_id ?? "") ?? []).map((id) => ({ ref: id })) : concept.data[name]
  const empty = value === undefined || value === null || (Array.isArray(value) && value.length === 0)
  return (
    <TableCell className="max-w-xs">
      {empty ? <span className="text-muted-foreground">{t("common.none")}</span> : <PropertyValue value={value} refs={refs} compact />}
    </TableCell>
  )
}
