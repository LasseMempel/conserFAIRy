import type { TFunction } from "i18next"
/** Download URLs of the RDF exports (WP-025, WP-036); plain links, not fetches. Slugs, ids and versions are URL-encoded. */
export type RdfFormat = "ttl" | "jsonld"
export const RDF_FORMATS: RdfFormat[] = ["ttl", "jsonld"]
export type TableFormat = RdfFormat | "csv"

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

/** The entries of a project as they are now, or of one of its releases (`/rdf`, WP-036; vocabularies so far). */
export function projectRdfUrl(slug: string, format: TableFormat, version?: string): string {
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

/** The linked-data downloads (Turtle, JSON-LD) of one export (a record, all records or a version), labelled for the download menu. */
export function linkedDataDownloads(url: (format: RdfFormat) => string, t: TFunction): Download[] {
  return RDF_FORMATS.map((format) => ({
    label: t("exports.linkedData", { format: t(`exports.formats.${format}`) }),
    href: url(format),
  }))
}

/** The downloads of a vocabulary: linked data, then the table of terms (CSV, ADR-0007). */
export function vocabularyDownloads(url: (format: TableFormat) => string, t: TFunction): Download[] {
  return [...linkedDataDownloads(url, t), { label: t("exports.table"), href: url("csv") }]
}
