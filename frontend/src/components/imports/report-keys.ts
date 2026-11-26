/** Report keys with a translated label (`importReport.keys.*`); any other key is shown with its raw name. */
export const REPORT_KEYS = [
  "scheme",
  "concepts",
  "deprecated",
  "version",
  "detected_namespace",
  "license",
  "found",
  "warning",
  "unknown_predicates",
  "dropped_literal_links",
  "subject",
  "property",
  "value",
  "ontology",
  "classes",
  "object_properties",
  "datatype_properties",
  "rdfs_terms",
  "imports",
  "iri",
  "status",
  "external_terms",
  "ignored_axioms",
  "ignored_subjects",
  "properties_without_domain",
  "properties_without_range",
  "profile",
  "default_class",
  "fields",
  "sections",
  "class_forms",
  "relations",
  "list",
  "reference",
  "groups",
  "bindings",
  "unsupported",
  "location",
  "notes",
  "literals_without_language",
  "mode",
  "ontology_project",
  "ontology_version",
  "properties_outside_ontology",
  "bindings_without_source",
  "scheme_uri",
  "warnings",
  "code",
  "project",
  "title",
  "uri",
  "namespace",
  "elements",
  "version_iri",
  "edition",
  "added",
  "changed",
  "reactivated",
  "removed",
  "unchanged",
  "samples",
  "total",
  "id",
  "label",
  "version_source",
  "shortened_texts",
  "addresses",
  "old",
  "notation",
  "codes",
  "kept",
  "repeated",
  "unusual",
  "file_code",
] as const

export type ReportKey = (typeof REPORT_KEYS)[number]

export function isReportKey(key: string): key is ReportKey {
  return (REPORT_KEYS as readonly string[]).includes(key)
}

/** Lists in a report are truncated by the backend; `<key>_total` holds the full count. */
export const TOTAL_SUFFIX = "_total"

/** How many items of a list are shown before "… and N more". */
export const LIST_LIMIT = 10

/** One moved entry of a report's `addresses` (WP-219): its old URI, the notation it got and the file's code it kept (WP-225). */
export type Move = { old: string; notation: string; file_code?: string }

/** The report's `addresses`; absent in reports of imports that kept their addresses (and in older reports). */
export function movesOf(report: Record<string, unknown>): Move[] {
  return Array.isArray(report.addresses) ? (report.addresses as Move[]) : []
}

/** How many of the file's codes were not kept because they repeat, and how many have unusual characters (WP-225). */
export function codeCountsOf(report: Record<string, unknown>): { repeated: number; unusual: number } {
  const codes = (report.codes ?? {}) as { repeated_total?: number; unusual_total?: number }
  return { repeated: codes.repeated_total ?? 0, unusual: codes.unusual_total ?? 0 }
}
