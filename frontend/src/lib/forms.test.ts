import { describe, expect, it } from "vitest"
import { formOrder } from "@/lib/forms"
import { projectFixture } from "@/test/fixtures"

const KUR = "https://www.w3id.org/conservation/terms/shapes"

describe("formOrder", () => {
  it("puts the recommended form first (newest import), then public forms, then the rest", () => {
    const forms = [
      projectFixture({ slug: "own", kind: "profile", visibility: "private", effective_uri: "https://x/own" }),
      projectFixture({ slug: "public", kind: "profile", visibility: "public", effective_uri: "https://x/public" }),
      projectFixture({ slug: "kur-old", kind: "profile", effective_uri: KUR, created_at: "2026-01-01T00:00:00Z" }),
      projectFixture({ slug: "kur-new", kind: "profile", effective_uri: KUR, created_at: "2026-11-01T00:00:00Z" }),
    ]
    expect(formOrder(forms, KUR).map((p) => p.slug)).toEqual(["kur-new", "kur-old", "public", "own"])
    expect(formOrder(forms, "").map((p) => p.slug)[0]).toBe("public")
  })
})
