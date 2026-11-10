import { describe, expect, it } from "vitest"
import { isValidSlug, slugFromFileName } from "@/lib/slug"
import { safeHttpUrl } from "@/lib/urls"

describe("slugs", () => {
  it("checks the backend format", () => {
    expect(isValidSlug("kur-ontologie")).toBe(true)
    expect(isValidSlug("ab")).toBe(false)
    expect(isValidSlug("Kur")).toBe(false)
    expect(isValidSlug("a--b")).toBe(false)
  })

  it("suggests a slug from a file name", () => {
    expect(slugFromFileName("KuR Ontologie (v2).ttl")).toBe("kur-ontologie-v2")
    expect(slugFromFileName("conservationthesaurus.ttl")).toBe("conservationthesaurus")
  })
})

describe("safeHttpUrl", () => {
  it("accepts http and https only", () => {
    expect(safeHttpUrl("https://example.org/a")).toBe("https://example.org/a")
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull()
    expect(safeHttpUrl("data:text/html,x")).toBeNull()
    expect(safeHttpUrl("not a url")).toBeNull()
  })
})
