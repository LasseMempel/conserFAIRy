import { describe, expect, it } from "vitest"
import { isAbsoluteId, isForeign, mayEditResource } from "@/lib/resources"
import { projectFixture } from "@/test/fixtures"
import localIds from "@/test/fixtures/local-ids.json"

// The same cases as the server's own/foreign rule (core/tests_resources_service.py, WP-206 D1).
const NS = "https://example.org/kur/"
const project = (patch = {}) => projectFixture({ effective_namespace: NS, role: "editor", ...patch })

describe("own and foreign follow the namespace (ADR-0032 § 2)", () => {
  it.each([
    ["a minted notation", "K1", false],
    ["a kept URI inside the namespace", `${NS}Painting`, false],
    ["a kept URI outside the namespace", "http://xmlns.com/foaf/0.1/Person", true],
    ["an entry of another platform project", "https://example.org/kur2/K1", true],
  ])("%s", (_, localId, foreign) => {
    expect(isForeign(project(), localId)).toBe(foreign)
  })

  // The case list the server checks too (core/tests_absolute_ids.py, WP-221): any `scheme:` is a full address.
  it.each(localIds.cases)("$id", ({ id, absolute, foreign }) => {
    expect(isAbsoluteId(id)).toBe(absolute)
    expect(isForeign(projectFixture({ effective_namespace: localIds.namespace }), id)).toBe(foreign)
  })

  it("does not depend on the origin; foreign entries are never editable, frozen projects not at all", () => {
    for (const origin of ["new", "continued", "reused"] as const) {
      expect(mayEditResource(project({ origin }), "http://www.cidoc-crm.org/cidoc-crm/E22_Human-Made_Object")).toBe(
        false
      )
      expect(mayEditResource(project({ origin }), `${NS}Painting`)).toBe(true)
    }
    expect(mayEditResource(project({ origin: "frozen" }), "K1")).toBe(false)
  })
})
