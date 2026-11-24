import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut, ResourceOut } from "@/api/app/types.gen"
import { EntryNames } from "@/components/ontology/entry-names"
import { SelectableRow } from "@/components/ontology/selectable-row"
import { ValueSummary } from "@/components/ontology/value-summary"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { ColumnHeader } from "@/components/resources/table/column-header"
import { TableSearch } from "@/components/resources/table/table-search"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table"
import { useEntryTable } from "@/hooks/use-entry-table"
import type { TermClasses } from "@/hooks/use-term-classes"
import { entryLabel, namesOf, namesText, type EntryName, type NameSources } from "@/lib/entry-names"
import type { LangMap } from "@/lib/lang"
import { isForeign } from "@/lib/resources"

type Row = { property: ResourceOut; id: string; label: string; basedOn: EntryName[] }

type Props = {
  project: ProjectOut
  /** The properties the switches leave in. */
  properties: ResourceOut[]
  refs: RefHandler
  terms?: TermClasses
  names: NameSources
  selected: string | null
}

const COLUMNS = {
  label: (row: Row) => row.label,
  basedOn: (row: Row) => namesText(row.basedOn),
}

function rowsOf(properties: ResourceOut[], names: NameSources): Row[] {
  return properties.flatMap((property): Row[] =>
    property.local_id
      ? [
          {
            property,
            id: property.local_id,
            label: entryLabel(property.local_id, property.data.label as LangMap | undefined, names.lang),
            basedOn: namesOf(property.data.subPropertyOf, names),
          },
        ]
      : []
  )
}

/** Object and datatype properties with "applies to", the value in plain words (WP-124) and "based on" naming every superproperty,
 * own and foreign, in plain words (WP-129); search, sort, and "only empty" for properties based on none. A row opens its entry. */
export function PropertyTable({ project, properties, refs, terms, names, selected }: Props) {
  const { t } = useTranslation()
  const rows = useMemo(() => rowsOf(properties, names), [properties, names])
  const { query, setQuery, view, change, shown } = useEntryTable(rows, COLUMNS, names.lang)
  const plain = (label: string) => (
    <ColumnHeader label={label} sortKey={null} missingKey={null} view={view} onChange={change} />
  )
  return (
    <div className="grid content-start gap-2">
      <TableSearch value={query} onChange={setQuery} label={t("ontology.table.searchProperties")} />
      <Table aria-label={t("ontology.table.properties")}>
        <TableHeader>
          <TableRow>
            <ColumnHeader
              label={t("resources.label")}
              sortKey="label"
              missingKey={null}
              view={view}
              onChange={change}
            />
            {plain(t("resources.properties.domain"))}
            {plain(t("resources.properties.range"))}
            <ColumnHeader
              label={t("ontology.table.basedOn")}
              sortKey="basedOn"
              missingKey="basedOn"
              view={view}
              onChange={change}
            />
            {plain(t("resources.status"))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map(({ property, id, label, basedOn }) => (
            <SelectableRow key={id} selected={id === selected}>
              <TableCell>
                <button
                  type="button"
                  className="text-left underline-offset-2 hover:underline"
                  onClick={() => refs.open(id)}
                >
                  {label}
                </button>
              </TableCell>
              <TableCell>
                <PropertyValue value={property.data.domain} refs={refs} compact />
              </TableCell>
              <TableCell>{terms && <ValueSummary property={property} terms={terms} refs={refs} />}</TableCell>
              <TableCell>
                <EntryNames names={basedOn} onOpen={refs.open} />
              </TableCell>
              <TableCell className="flex flex-wrap gap-1">
                {property.status === "deprecated" && <Badge variant="destructive">{t("resources.deprecated")}</Badge>}
                {isForeign(project, id) && <Badge variant="secondary">{t("resources.foreign")}</Badge>}
              </TableCell>
            </SelectableRow>
          ))}
        </TableBody>
      </Table>
      {shown.length === 0 && <p className="text-sm text-muted-foreground">{t("resources.empty")}</p>}
    </div>
  )
}
