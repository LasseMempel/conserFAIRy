import type { TFunction } from "i18next"
/** Download URLs of the RDF exports (WP-025, WP-036, WP-179); plain links, not fetches. Slugs, ids and versions are URL-encoded. */
export type RdfFormat = "ttl" | "jsonld"
export const RDF_FORMATS: RdfFormat[] = ["ttl", "jsonld"]
/** The formats of `/rdf`: each project kind offers its own (vocabularies + CSV, ontologies + RDF/XML). */
export type LinkedDataFormat = RdfFormat | "xml"
export type EntriesFormat = LinkedDataFormat | "csv"

import { appPath } from "@/lib/paths"

const enc = encodeURIComponent

export function recordExportUrl(slug: string, id: string, format: RdfFormat): string {
  return appPath(`/api/projects/${enc(slug)}/records/${enc(id)}/export?format=${format}`)
}

export function projectExportUrl(slug: string, format: RdfFormat): string {
  return appPath(`/api/projects/${enc(slug)}/export?format=${format}`)
}

export function releaseExportUrl(slug: string, version: string, format: RdfFormat): string {
  return appPath(`/api/projects/${enc(slug)}/releases/${enc(version)}/export?format=${format}`)
}

/** The entries of a vocabulary or ontology as they are now, or of one of its releases (`/rdf`, WP-036, WP-179). */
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

function linkedDataDownload(format: LinkedDataFormat, href: string, t: TFunction): Download {
  return { label: t("exports.linkedData", { format: t(`exports.formats.${format}`) }), href }
}

/** The linked-data downloads (Turtle, JSON-LD) of one export (a record, all records or a version), labelled for the download menu. */
export function linkedDataDownloads(url: (format: RdfFormat) => string, t: TFunction): Download[] {
  return RDF_FORMATS.map((format) => linkedDataDownload(format, url(format), t))
}

/** The downloads of a vocabulary: linked data, then the table of terms (CSV, ADR-0007). */
export function vocabularyDownloads(url: (format: EntriesFormat) => string, t: TFunction): Download[] {
  return [...linkedDataDownloads(url, t), { label: t("exports.table"), href: url("csv") }]
}

/** The downloads of a data model (OWL): Turtle, JSON-LD and RDF/XML for Protégé and older tools (WP-179 D1). */
export function ontologyDownloads(url: (format: EntriesFormat) => string, t: TFunction): Download[] {
  return [...linkedDataDownloads(url, t), linkedDataDownload("xml", url("xml"), t)]
}

/** The downloads of a project's entries by kind (none for profiles and documentation). */
export function entriesDownloads(kind: string | undefined, url: (format: EntriesFormat) => string, t: TFunction) {
  if (kind === "vocabulary") return vocabularyDownloads(url, t)
  return kind === "ontology" ? ontologyDownloads(url, t) : []
}
