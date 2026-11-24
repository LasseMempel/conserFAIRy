import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut, ResourceOut } from "@/api/app/types.gen"
import { EntryNames } from "@/components/ontology/entry-names"
import { SelectableRow } from "@/components/ontology/selectable-row"
import { ColumnHeader } from "@/components/resources/table/column-header"
import { TableSearch } from "@/components/resources/table/table-search"
import { Badge } from "@/components/ui/badge"
import { useEntryTable } from "@/hooks/use-entry-table"
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table"
import { entryLabel, namesOf, namesText, type EntryName, type NameSources } from "@/lib/entry-names"
import type { LangMap } from "@/lib/lang"
import { isForeign } from "@/lib/resources"

type Row = { id: string; label: string; parents: EntryName[]; deprecated: boolean; foreign: boolean }

type Props = {
  project: ProjectOut
  /** The classes the switches leave in. */
  classes: ResourceOut[]
  names: NameSources
  selected: string | null
  onSelect: (id: string) => void
}

const COLUMNS = {
  label: (row: Row) => row.label,
  kindOf: (row: Row) => namesText(row.parents),
}

/** One row per class (every class is loaded, so search and sort run in the browser). */
function rowsOf(project: ProjectOut, classes: ResourceOut[], names: NameSources): Row[] {
  return classes.flatMap((c): Row[] =>
    c.local_id
      ? [
          {
            id: c.local_id,
            label: entryLabel(c.local_id, c.data.label as LangMap | undefined, names.lang),
            parents: namesOf(c.data.subClassOf, names),
            deprecated: c.status === "deprecated",
            foreign: isForeign(project, c.local_id),
          },
        ]
      : []
  )
}

/** The classes as a table beside the graph (WP-129, Q123): name, "is a kind of" naming every parent (own and foreign, in plain
 * words) and status; search, sort, and "only empty" for classes without a parent. Selecting a row selects the class. */
export function ClassTable(props: Props) {
  const { t } = useTranslation()
  const { project, classes, names, selected, onSelect } = props
  const rows = useMemo(() => rowsOf(project, classes, names), [project, classes, names])
  const { query, setQuery, view, change, shown } = useEntryTable(rows, COLUMNS, names.lang)
  const header = (key: keyof typeof COLUMNS, label: string, missing = false) => (
    <ColumnHeader label={label} sortKey={key} missingKey={missing ? key : null} view={view} onChange={change} />
  )
  return (
    <div className="grid content-start gap-2">
      <TableSearch value={query} onChange={setQuery} label={t("ontology.table.searchClasses")} />
      <Table aria-label={t("ontology.table.classes")}>
        <TableHeader>
          <TableRow>
            {header("label", t("resources.label"))}
            {header("kindOf", t("ontology.graph.kindOf"), true)}
            <ColumnHeader
              label={t("resources.status")}
              sortKey={null}
              missingKey={null}
              view={view}
              onChange={change}
            />
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <SelectableRow key={row.id} selected={row.id === selected}>
              <TableCell>
                <button
                  type="button"
                  className="text-left underline-offset-2 hover:underline"
                  onClick={() => onSelect(row.id)}
                >
                  {row.label}
                </button>
              </TableCell>
              <TableCell>
                <EntryNames names={row.parents} onOpen={onSelect} />
              </TableCell>
              <TableCell className="flex flex-wrap gap-1">
                {row.deprecated && <Badge variant="destructive">{t("resources.deprecated")}</Badge>}
                {row.foreign && <Badge variant="secondary">{t("resources.foreign")}</Badge>}
              </TableCell>
            </SelectableRow>
          ))}
        </TableBody>
      </Table>
      {shown.length === 0 && <p className="text-sm text-muted-foreground">{t("resources.empty")}</p>}
    </div>
  )
}
