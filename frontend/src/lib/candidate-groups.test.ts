import { describe, expect, it } from "vitest"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { candidateKey, groupCandidates, preselected } from "@/lib/candidate-groups"

const OWN = { project: "kur", version: "1", title: { en: "Conservation" }, own: true }
const CRM = { project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" }, own: false }
const SCI = { project: "crmsci", version: "3.2", title: { en: "CRMsci" }, own: false }
const c = (uri: string, extra: Partial<PropertyCandidateOut> = {}): PropertyCandidateOut => ({
  uri,
  label: { en: uri },
  definition: {},
  kind: "object",
  ranges: [],
  inherited: false,
  source: OWN,
  reverse: false,
  reverse_label: {},
  ...extra,
})

describe("groupCandidates (WP-136)", () => {
  it("puts the own data model first, then each built-on release in order, then the reverse relations", () => {
    const groups = groupCandidates(
      [c("crm1", { source: CRM, inherited: true }), c("own1"), c("sci1", { source: SCI }), c("crm2", { source: CRM })],
      [c("own1", { reverse: true })]
    )
    expect(groups.map((g) => [g.kind, g.title.en, g.items.map(candidateKey)])).toEqual([
      ["own", "Conservation", ["own1"]],
      ["built-on", "CIDOC CRM", ["crm1", "crm2"]],
      ["built-on", "CRMsci", ["sci1"]],
      ["reverse", undefined, ["^own1"]],
    ])
  })

  it("leaves out empty groups and ticks only the class's own properties of the own data model", () => {
    expect(groupCandidates([], []).length).toBe(0)
    expect(preselected(c("a"))).toBe(true)
    expect(preselected(c("a", { inherited: true }))).toBe(false)
    expect(preselected(c("a", { source: CRM }))).toBe(false)
    expect(preselected(c("a", { reverse: true }))).toBe(false)
  })
})
