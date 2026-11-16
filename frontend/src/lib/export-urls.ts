import type { TFunction } from "i18next"
/** Download URLs of the RDF exports (WP-025); plain links, not fetches. Slugs, ids and versions are URL-encoded. */
export type RdfFormat = "ttl" | "jsonld"
export const RDF_FORMATS: RdfFormat[] = ["ttl", "jsonld"]

import { appPath } from "@/lib/paths"

const enc = encodeURIComponent

/** A record address `<word>/<id>` (WP-148) keeps its `/`; each segment is encoded. */
export function recordExportUrl(slug: string, id: string, format: RdfFormat): string {
  const address = id.split("/").map(enc).join("/")
  return appPath(`/api/projects/${enc(slug)}/records/${address}/export?format=${format}`)
}

export function projectExportUrl(slug: string, format: RdfFormat): string {
  return appPath(`/api/projects/${enc(slug)}/export?format=${format}`)
}

export function releaseExportUrl(slug: string, version: string, format: RdfFormat): string {
  return appPath(`/api/projects/${enc(slug)}/releases/${enc(version)}/export?format=${format}`)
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
