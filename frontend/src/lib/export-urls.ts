import type { TFunction } from "i18next"
/** Download URLs of the RDF exports (WP-025, WP-036, WP-179); plain links, not fetches. Slugs, ids and versions are URL-encoded. */
export type RdfFormat = "ttl" | "jsonld"
export const RDF_FORMATS: RdfFormat[] = ["ttl", "jsonld"]
/** The formats of `/rdf`: each project kind offers its own (vocabularies + CSV, ontologies + RDF/XML). */
export type LinkedDataFormat = RdfFormat | "xml"
export type EntriesFormat = LinkedDataFormat | "csv"

import { appPath } from "@/lib/paths"

const enc = encodeURIComponent

/** One entry (WP-212), as it is now or of one release: a record by its path, a term, class or property by `?id=`. */
export type EntryTarget = { record: string } | { resource: string }

export function entryRdfUrl(slug: string, entry: EntryTarget, format: RdfFormat, version?: string): string {
  const release = version === undefined ? "" : `/releases/${enc(version)}`
  const base = `/api/projects/${enc(slug)}${release}`
  if ("record" in entry) return appPath(`${base}/records/${enc(entry.record)}/rdf?format=${format}`)
  return appPath(`${base}/resources/item/rdf?${new URLSearchParams({ id: entry.resource, format })}`)
}

/** A project as it is now, or one of its releases (`/rdf`, WP-047): entries, the form's shapes or the records, by kind. */
export function projectRdfUrl(slug: string, format: EntriesFormat, version?: string): string {
  const release = version === undefined ? "" : `/releases/${enc(version)}`
  return appPath(`/api/projects/${enc(slug)}${release}/rdf?format=${format}`)
}

/** A JSON pointer as a path (`/a/0/b` → `["a", 0, "b"]`), unescaping `~1` and `~0`. */
export function pointerPath(pointer: string): (string | number)[] {
  return pointer
    .split("/")
    .slice(1)
    .map((part) => {
      const key = part.replaceAll("~1", "/").replaceAll("~0", "~")
      return /^\d+$/.test(key) ? Number(key) : key
    })
}

export type Download = { label: string; href: string }

function download(format: EntriesFormat, href: string, t: TFunction): Download {
  if (format === "csv") return { label: t("exports.table"), href }
  return { label: t("exports.linkedData", { format: t(`exports.formats.${format}`) }), href }
}

/** The formats of `/rdf` by project kind: vocabularies add the table of terms (CSV, ADR-0007), data models RDF/XML for Protégé
 * and older tools (WP-179 D1); forms and documentation offer linked data only. */
const KIND_FORMATS: Record<string, EntriesFormat[]> = {
  vocabulary: [...RDF_FORMATS, "csv"],
  ontology: [...RDF_FORMATS, "xml"],
  profile: RDF_FORMATS,
  documentation: RDF_FORMATS,
}

/** The downloads of one export in the given formats (linked data by default), labelled for the download menu. */
export function linkedDataDownloads<F extends EntriesFormat = RdfFormat>(
  url: (format: F) => string,
  t: TFunction,
  formats: readonly F[] = RDF_FORMATS as F[]
): Download[] {
  return formats.map((format) => download(format, url(format), t))
}

/** The downloads of a project by kind, as it is now or of one release (WP-047 task 3). */
export function projectDownloads(kind: string | undefined, slug: string, t: TFunction, version?: string): Download[] {
  return linkedDataDownloads((format) => projectRdfUrl(slug, format, version), t, KIND_FORMATS[kind ?? ""] ?? [])
}
