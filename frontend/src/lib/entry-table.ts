import type { SortState } from "@/components/resources/table/column-header"

/** The text of each sortable column of a row (several names joined), by column key. */
export type ColumnTexts<R> = Record<string, (row: R) => string>

/**
 * The rows a table of classes or properties shows (WP-129, sorted and filtered in the browser, as all of them are loaded): those
 * whose label or column texts contain `query`, only those with an empty `missing` column, sorted by `sort` (`-` prefix: Z–A).
 */
export function shownRows<R>(rows: R[], columns: ColumnTexts<R>, query: string, view: SortState, lang: string): R[] {
  const needle = query.trim().toLocaleLowerCase(lang)
  const texts = Object.values(columns)
  const hits = needle
    ? rows.filter((row) => texts.some((text) => text(row).toLocaleLowerCase(lang).includes(needle)))
    : rows
  const missing = view.missing ? columns[view.missing] : undefined
  const kept = missing ? hits.filter((row) => !missing(row)) : hits
  const key = view.sort?.replace(/^-/, "")
  const sortText = key ? columns[key] : undefined
  if (!sortText) return kept
  const sign = view.sort?.startsWith("-") ? -1 : 1
  return [...kept].sort((a, b) => sign * sortText(a).localeCompare(sortText(b), lang))
}
