import { describe, expect, it } from "vitest"
import type { ProfileField } from "@/lib/profile-draft"
import { recordKeyPaths } from "@/lib/record-keys"

/** WP-158: the same record keys as the backend `ProfileTree.field_keys` (core/tests_profile_schema.py covers that side). */
const EX = "https://example.org/onto/"
const OTHER = "https://example.org/other#"
const field = (path: ProfileField["path"], order: number, extra: Partial<ProfileField> = {}): ProfileField => ({
  path,
  obligation: "optional",
  value_kind: "text",
  widget: "text",
  order,
  ...extra,
})

describe("recordKeyPaths", () => {
  it("joins local names, marks inverse steps, qualifies shared properties and numbers clashing local names", () => {
    const fields = [
      field([{ property: EX + "name" }], 10),
      field([{ property: OTHER + "name" }], 20),
      field([{ property: EX + "has", class: EX + "A" }, { property: EX + "note" }], 30),
      field([{ property: EX + "has", class: EX + "B" }], 40),
      field([{ property: EX + "made", inverse: true }], 50),
      field([{ property: EX + "list" }], 60, { value_kind: "entity", nesting: "list", target_class: EX + "C" }),
    ]
    expect([...recordKeyPaths(fields).values()]).toEqual(["name", "name~2", "has@A/note", "has@B", "^made"])
  })
})
