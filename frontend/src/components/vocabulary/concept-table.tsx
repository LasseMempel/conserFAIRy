import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyOut, ResourceOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import type { RefHandler } from "@/components/resources/property-value"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table"
import { LangText } from "@/components/values/lang-text"
import { ColumnHeader } from "@/components/vocabulary/column-header"
import { ColumnPicker } from "@/components/vocabulary/column-picker"
import { ConceptCell } from "@/components/vocabulary/concept-cell"
import { EditableCell } from "@/components/vocabulary/editable-cell"
import { BranchFilter, CompareFilter, StatusFilter } from "@/components/vocabulary/table-filters"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { CONCEPT, useRegistry, useResourcePage } from "@/hooks/use-resources"
import { useTableView } from "@/hooks/use-table-view"
import { toProblem } from "@/lib/api-errors"
import { notationOf } from "@/lib/resources"
import {
  columnAbilities,
  editableField,
  shownColumns,
  STATUS_COLUMN,
  TERM,
  toQuery,
  type TableView,
} from "@/lib/table-view"
import { labelOf, type Tree } from "@/lib/tree"

const PAGE_SIZE = 50

type Props = {
  slug: string
  lang: string
  languages: string[]
  tree?: Tree
  onSelect: (localId: string) => void
  /** Whether the caller may change this entry in the cells (WP-123; the same rule as the detail panel's edit button). */
  mayEdit?: (localId: string) => boolean
}
/** One shown column, once per language when it is a language text and a compare language is chosen. */
type Column = { name: string; property?: PropertyOut; lang: string; first: boolean }

function columnsOf(names: string[], properties: PropertyOut[], lang: string, compare: string | null): Column[] {
  const term = properties.find((p) => p.name === TERM)
  const termCompare = compare ? [{ name: TERM, property: term, lang: compare, first: false }] : []
  return [
    ...termCompare,
    ...names.flatMap((name) => {
      const property = properties.find((p) => p.name === name)
      const main = { name, property, lang, first: true }
      return property?.lang && compare ? [main, { ...main, lang: compare, first: false }] : [main]
    }),
  ]
}

/** The fixed first cell: the term (opens the entry) with its code as a secondary line (ADR-0023). */
function TermCell({ concept, lang, onSelect }: { concept: ResourceOut; lang: string; onSelect: (id: string) => void }) {
  return (
    <TableCell className="grid gap-0.5">
      <button
        type="button"
        className="text-left underline-offset-2 hover:underline"
        onClick={() => onSelect(concept.local_id ?? "")}
      >
        <LangText value={concept.data[TERM] as Record<string, string>} lang={lang} />
      </button>
      <span className="font-mono text-xs text-muted-foreground">{notationOf(concept)}</span>
    </TableCell>
  )
}

type HeaderArgs = {
  properties: PropertyOut[]
  columns: Column[]
  names: string[]
  lang: string
  compare: string | null
  view: TableView
  change: (patch: Partial<TableView>) => void
}

/** The header row: the fixed term column, then each shown column with the menu its abilities allow. */
function useHeaders({ properties, columns, names, lang, compare, view, change }: HeaderArgs) {
  const { t } = useTranslation()
  const label = usePropertyLabel()
  const hide = (name: string) =>
    change({
      columns: names.filter((column) => column !== name),
      sort: view.sort?.replace(/^-/, "") === columnAbilities(name, properties).sort ? null : view.sort,
      missing: view.missing === name ? null : view.missing,
    })
  const header = (column: Column) => {
    const text = column.name === STATUS_COLUMN ? t("resources.status") : label(column.name)
    if (!column.first) {
      return (
        <ColumnHeader
          key={`${column.name}@${column.lang}`}
          label={`${text} (${column.lang})`}
          sortKey={null}
          missingKey={null}
          view={view}
          onChange={change}
        />
      )
    }
    const abilities = columnAbilities(column.name, properties)
    return (
      <ColumnHeader
        key={column.name}
        label={column.property?.lang && compare ? `${text} (${column.lang})` : text}
        sortKey={abilities.sort}
        missingKey={abilities.missing ? column.name : null}
        view={view}
        onChange={change}
        onHide={() => hide(column.name)}
      />
    )
  }
  return [
    <ColumnHeader
      key={TERM}
      label={compare ? `${label(TERM)} (${lang})` : label(TERM)}
      sortKey={columnAbilities(TERM, properties).sort}
      missingKey={null}
      view={view}
      onChange={change}
    />,
    ...columns.map(header),
  ]
}

/** Terms page by page (server-side, WP-117): columns from the property registry, sort, filters and a compare language, kept per project
 * in this browser (WP-032). */
export function ConceptTable({ slug, lang, languages, tree, onSelect, mayEdit = () => false }: Props) {
  const { t } = useTranslation()
  const [q, setQ] = useState("")
  const [offset, setOffset] = useState(0)
  const [view, setView] = useTableView(slug)
  const registry = useRegistry(CONCEPT)
  const properties = registry.data ?? []
  const compare = view.compare && view.compare !== lang && languages.includes(view.compare) ? view.compare : null
  const names = shownColumns(view, properties)
  const columns = columnsOf(names, properties, lang, compare)
  const change = (patch: Partial<TableView>) => {
    setView(patch)
    setOffset(0)
  }
  const headers = useHeaders({ properties, columns, names, lang, compare, view, change })
  const page = useResourcePage(slug, { type: CONCEPT, q, limit: PAGE_SIZE, offset, ...toQuery(view, lang) })
  const count = page.data?.count ?? 0
  const refs: RefHandler = { label: (id) => (tree?.nodes.has(id) ? labelOf(tree, id) : null), open: onSelect }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={q}
          placeholder={t("resources.searchLabels")}
          aria-label={t("resources.searchLabels")}
          className="max-w-sm"
          onChange={(e) => {
            setQ(e.target.value)
            setOffset(0)
          }}
        />
        <StatusFilter value={view.status} onChange={change} />
        <BranchFilter value={view.under} tree={tree} onChange={change} />
        <CompareFilter value={compare} languages={languages} lang={lang} onChange={change} />
        <span className="ml-auto">
          <ColumnPicker properties={properties} shown={names} onChange={(next) => change({ columns: next })} />
        </span>
      </div>
      {page.error && <ProblemAlert problem={toProblem(page.error)} />}
      <Table>
        <TableHeader>
          <TableRow>{headers}</TableRow>
        </TableHeader>
        <TableBody>
          {page.data?.items.map((concept) => (
            <TableRow key={concept.local_id} className="group/row">
              <TermCell concept={concept} lang={lang} onSelect={onSelect} />
              {columns.map((column) => {
                const cell = { concept, name: column.name, property: column.property, lang: column.lang, tree, refs }
                const field = mayEdit(concept.local_id ?? "") ? editableField(column.name, properties) : undefined
                return field ? (
                  <EditableCell
                    key={`${column.name}@${column.lang}`}
                    {...cell}
                    field={field}
                    slug={slug}
                    properties={properties}
                  />
                ) : (
                  <ConceptCell key={`${column.name}@${column.lang}`} {...cell} />
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {page.data && count === 0 && <p className="text-sm text-muted-foreground">{t("resources.empty")}</p>}
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {t("resources.range", { from: count ? offset + 1 : 0, to: Math.min(offset + PAGE_SIZE, count), count })}
        </span>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
          >
            {t("resources.previous")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={offset + PAGE_SIZE >= count}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            {t("resources.next")}
          </Button>
        </div>
      </div>
    </div>
  )
}
