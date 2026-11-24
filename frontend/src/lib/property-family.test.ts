import { describe, expect, it } from "vitest"
import type { ResourceOut } from "@/api/app/types.gen"
import type { NameSources } from "@/lib/entry-names"
import { propertyFamilies } from "@/lib/property-family"

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const property = (local_id: string, label: string, subPropertyOf?: unknown): ResourceOut => ({
  local_id,
  type: "owl:ObjectProperty",
  uri: null,
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "",
  data: { label: { en: label }, ...(subPropertyOf ? { subPropertyOf } : {}) },
})
const properties = [
  property("treated", "treated object", [{ uri: `${CRM}P16_used_specific_object` }]),
  property("cleaned", "cleaned object", [{ ref: "treated" }]),
]
const sources: NameSources = {
  own: (id) => (id === "treated" ? "treated object" : id === "cleaned" ? "cleaned object" : null),
  builtOn: (uri) =>
    uri === `${CRM}P16_used_specific_object` ? { en: "P16 used specific object (was used for)" } : null,
  lang: "en",
}

describe("propertyFamilies (WP-129)", () => {
  it("names what a property is based on, own and from CRM, and the own properties based on it", () => {
    const families = propertyFamilies(properties, sources)
    expect(families.get("treated")).toEqual({
      basedOn: [
        { id: `${CRM}P16_used_specific_object`, label: "used specific object (was used for)", place: "builtOn" },
      ],
      specific: ["cleaned object"],
    })
    expect(families.get("cleaned")).toEqual({
      basedOn: [{ id: "treated", label: "treated object", place: "own" }],
      specific: [],
    })
  })
})
