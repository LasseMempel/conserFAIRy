import { describe, expect, it } from "vitest"
import type { ClassForm } from "@/lib/class-forms"
import { FormsDraft } from "@/lib/forms-draft"
import { fieldKey, type ProfileField } from "@/lib/profile-draft"

/** WP-158 review: the identifier field follows its field when the fields of the page change. */
const EX = "https://example.org/onto/"
const OTHER = "https://example.org/other#"
const OBJ = EX + "Obj"
const text = (property: string, order: number): ProfileField => ({
  path: [{ property }],
  label: { en: property },
  obligation: "optional",
  value_kind: "text",
  widget: "text",
  order,
})
const NAME = text(EX + "name", 10)
const OTHER_NAME = text(OTHER + "name", 20)
const forms = (identifier: string) =>
  new FormsDraft(
    [{ class: OBJ, word: "object", identifier_field: identifier, groups: [], fields: [NAME, OTHER_NAME] }],
    OBJ
  )
const identifierOf = (draft: FormsDraft) => (draft.form(OBJ) as ClassForm).identifier_field

describe("FormsDraft.withDraft keeps the identifier field", () => {
  it("renames the key when the field's record key changes", () => {
    const before = forms("name~2")
    const after = before.withDraft(OBJ, before.draftOf(OBJ).remove(fieldKey(NAME)))
    expect(identifierOf(after)).toBe("name")
  })

  it("clears it when the field is removed (none = generated number)", () => {
    const before = forms("name")
    const after = before.withDraft(OBJ, before.draftOf(OBJ).remove(fieldKey(NAME)))
    expect(identifierOf(after)).toBeNull()
  })

  it("leaves it alone when other fields change", () => {
    const before = forms("name")
    const after = before.withDraft(OBJ, before.draftOf(OBJ).update(fieldKey(OTHER_NAME), { label: { en: "Alias" } }))
    expect(identifierOf(after)).toBe("name")
  })
})
