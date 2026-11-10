import { describe, expect, it } from "vitest"
import { fieldKey, fittingWidgets, ProfileDraft, type ProfileField } from "@/lib/profile-draft"

const P = (name: string, cls?: string) => ({ property: `https://ex.org/${name}`, ...(cls ? { class: cls } : {}) })
const field = (path: ReturnType<typeof P>[], order: number, extra: Partial<ProfileField> = {}): ProfileField =>
  ({ path, order, obligation: "optional", value_kind: "text", widget: "text" as const, label: { en: path.at(-1)!.property.split("/").pop()! }, ...extra })

const PART = field([P("documents", "https://ex.org/Part")], 30, { value_kind: "entity", nesting: "inline", widget: "details", group: "g1" })
const draft = new ProfileDraft([
  field([P("name")], 10, { group: "g1" }),
  field([P("note")], 20, { group: "g1" }),
  PART,
  field([P("documents", "https://ex.org/Part"), P("partNote")], 40),
  field([P("documents", "https://ex.org/Part"), P("size")], 50),
  field([P("other")], 60, { group: "g2" }),
], [{ id: "g1", label: { en: "One" }, order: 1 }, { id: "g2", label: { en: "Two" }, order: 2 }])
const labels = (fields: ProfileField[]) => fields.map((f) => f.label!.en)

describe("ProfileDraft", () => {
  it("nests fields in their section and groups the top level", () => {
    expect(labels(draft.childrenOf(PART))).toEqual(["partNote", "size"])
    expect(draft.topLevelByGroup().map((g) => [g.group?.id, labels(g.fields)])).toEqual([
      ["g1", ["name", "note", "documents"]], ["g2", ["other"]]])
  })

  it("moves within siblings of the same group, not across groups", () => {
    const moved = draft.move(fieldKey(draft.fields[1]), -1)
    expect(labels(moved.childrenOf(null).filter((f) => f.group === "g1"))).toEqual(["note", "name", "documents"])
    expect(draft.move(fieldKey(PART), 1)).toBe(draft)  // last of its group
    expect(labels(draft.move(fieldKey(draft.fields[4]), -1).childrenOf(PART))).toEqual(["size", "partNote"])
  })

  it("removing a section removes its fields", () => {
    expect(labels(draft.remove(fieldKey(PART)).fields)).toEqual(["name", "note", "other"])
  })

  it("updates one field and tells whether a group is used", () => {
    const next = draft.update(fieldKey(draft.fields[0]), { obligation: "mandatory" })
    expect(next.fields[0].obligation).toBe("mandatory")
    expect(draft.fields[0].obligation).toBe("optional")
    expect(draft.isGroupUsed("g2")).toBe(true)
    expect(draft.isGroupUsed("g3")).toBe(false)
  })
})

describe("fittingWidgets", () => {
  const widgets = { text: ["text", "textarea", "select", "checkbox"], date: ["date", "select"] }
  it("offers select only with options and yes/no only for booleans", () => {
    expect(fittingWidgets(field([P("a")], 1), widgets)).toEqual(["text", "textarea"])
    expect(fittingWidgets(field([P("a")], 1, { datatype: "http://www.w3.org/2001/XMLSchema#boolean" }), widgets)).toContain("checkbox")
    expect(fittingWidgets(field([P("a")], 1, { value_kind: "date", options: [{ value: "x" }] }), widgets)).toEqual(["date", "select"])
  })
})
