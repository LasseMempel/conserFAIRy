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
] as const

export type ReportKey = (typeof REPORT_KEYS)[number]

export function isReportKey(key: string): key is ReportKey {
  return (REPORT_KEYS as readonly string[]).includes(key)
}

/** Lists in a report are truncated by the backend; `<key>_total` holds the full count. */
export const TOTAL_SUFFIX = "_total"

/** How many items of a list are shown before "… and N more". */
export const LIST_LIMIT = 10
