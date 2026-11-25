import { describe, expect, it } from "vitest"
import i18n from "@/i18n"
import { entryRdfUrl, linkedDataDownloads, projectDownloads, projectRdfUrl } from "@/lib/export-urls"

const t = i18n.t.bind(i18n)
const hrefs = (kind: string | undefined, version?: string) =>
  projectDownloads(kind, "my proj", t, version).map((download) => download.href)

describe("export URLs (WP-047)", () => {
  it("builds every project download under /rdf, live and per release, with encoded parts", () => {
    expect(projectRdfUrl("my proj", "ttl")).toBe("/api/projects/my%20proj/rdf?format=ttl")
    expect(projectRdfUrl("p", "jsonld", "1.0/x")).toBe("/api/projects/p/releases/1.0%2Fx/rdf?format=jsonld")
  })

  it("offers each kind its own formats", () => {
    const rdf = (version = "") => ["ttl", "jsonld"].map((f) => `/api/projects/my%20proj${version}/rdf?format=${f}`)
    expect(hrefs("vocabulary")).toEqual([...rdf(), "/api/projects/my%20proj/rdf?format=csv"])
    expect(hrefs("ontology")).toEqual([...rdf(), "/api/projects/my%20proj/rdf?format=xml"])
    expect(hrefs("profile")).toEqual(rdf())
    expect(hrefs("documentation", "2")).toEqual(rdf("/releases/2"))
    expect(hrefs(undefined)).toEqual([])
  })

  it("labels linked data by format and the table of terms in plain words", () => {
    expect(projectDownloads("vocabulary", "v", t).map((download) => download.label)).toEqual([
      "as linked data (Turtle)",
      "as linked data (JSON-LD)",
      "as a table (CSV)",
    ])
    const record = linkedDataDownloads((format) => entryRdfUrl("doc", { record: "AB/12" }, format), t)
    expect(record.map((download) => download.href)).toEqual([
      "/api/projects/doc/records/AB%2F12/rdf?format=ttl",
      "/api/projects/doc/records/AB%2F12/rdf?format=jsonld",
    ])
  })

  it("builds the RDF of one entry, live and per release (WP-212)", () => {
    expect(entryRdfUrl("v", { resource: "https://x.org/a#b&c" }, "ttl")).toBe(
      "/api/projects/v/resources/item/rdf?id=https%3A%2F%2Fx.org%2Fa%23b%26c&format=ttl"
    )
    expect(entryRdfUrl("v", { resource: "AAAAAA" }, "jsonld", "1.0")).toBe(
      "/api/projects/v/releases/1.0/resources/item/rdf?id=AAAAAA&format=jsonld"
    )
    expect(entryRdfUrl("doc", { record: "AB12" }, "ttl", "2")).toBe(
      "/api/projects/doc/releases/2/records/AB12/rdf?format=ttl"
    )
  })
})
