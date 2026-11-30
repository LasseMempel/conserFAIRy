import { describe, expect, it } from "vitest"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { fieldKey, fittingWidgets, ProfileDraft, type ProfileField, relationOf } from "@/lib/profile-draft"

const P = (name: string, cls?: string) => ({ property: `https://ex.org/${name}`, ...(cls ? { class: cls } : {}) })
const field = (path: ReturnType<typeof P>[], order: number, extra: Partial<ProfileField> = {}): ProfileField => ({
  path,
  order,
  obligation: "optional",
  value_kind: "text",
  widget: "text" as const,
  label: { en: path.at(-1)!.property.split("/").pop()! },
  ...extra,
})

const PART = field([P("documents", "https://ex.org/Part")], 30, {
  value_kind: "entity",
  target_class: "https://ex.org/Part",
  widget: "details",
  group: "g1",
})
const draft = new ProfileDraft(
  [
    field([P("name")], 10, { group: "g1" }),
    field([P("note")], 20, { group: "g1" }),
    PART,
    field([P("documents", "https://ex.org/Part"), P("partNote")], 40),
    field([P("documents", "https://ex.org/Part"), P("size")], 50),
    field([P("other")], 60, { group: "g2" }),
  ],
  [
    { id: "g1", label: { en: "One" }, order: 1 },
    { id: "g2", label: { en: "Two" }, order: 2 },
  ]
)
const labels = (fields: ProfileField[]) => fields.map((f) => f.label!.en)

describe("ProfileDraft", () => {
  it("derives the relation of an entity field from the pages (WP-227 D1)", () => {
    const back: ProfileField = {
      ...field([P("about")], 70, { value_kind: "entity", target_class: "https://ex.org/Plan" }),
      path: [{ property: "https://ex.org/about", inverse: true }],
    }
    const pages = new Set(["https://ex.org/Plan", "https://ex.org/Part"])
    expect([relationOf(PART, new Set()), relationOf(PART, pages), relationOf(back, pages)]).toEqual([
      "part",
      "here",
      "there",
    ])
    expect(relationOf(draft.fields[0], pages)).toBeNull()
    const linked = new ProfileDraft(draft.fields, draft.groups, pages) // a class with a page is no section: no fields inside
    expect(linked.parentOf(draft.fields[3])).toBeNull()
  })

  it("nests fields in their section and groups the top level", () => {
    expect(labels(draft.childrenOf(PART))).toEqual(["partNote", "size"])
    expect(draft.topLevelByGroup().map((g) => [g.group?.id, labels(g.fields)])).toEqual([
      ["g1", ["name", "note", "documents"]],
      ["g2", ["other"]],
    ])
  })

  it("moves within siblings of the same group, not across groups", () => {
    const moved = draft.move(fieldKey(draft.fields[1]), -1)
    expect(labels(moved.childrenOf(null).filter((f) => f.group === "g1"))).toEqual(["note", "name", "documents"])
    expect(draft.move(fieldKey(PART), 1)).toBe(draft) // last of its group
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
    expect(
      fittingWidgets(field([P("a")], 1, { datatype: "http://www.w3.org/2001/XMLSchema#boolean" }), widgets)
    ).toContain("checkbox")
    expect(fittingWidgets(field([P("a")], 1, { value_kind: "date", options: [{ value: "x" }] }), widgets)).toEqual([
      "date",
      "select",
    ])
  })
})

describe("ProfileDraft.addField (WP-094)", () => {
  const candidate = (name: string, extra: Partial<PropertyCandidateOut> = {}): PropertyCandidateOut => ({
    uri: `https://ex.org/${name}`,
    label: { en: name },
    definition: {},
    kind: "datatype",
    ranges: [],
    source: { project: "kur", version: "1", title: {}, own: true },
    role: null,
    reverse: false,
    inverse: null,
    reverse_label: {},
    inherited: false,
    value_kind: "text",
    datatype: "http://www.w3.org/2001/XMLSchema#string",
    ...extra,
  })
  const relation = candidate("hasPiece", {
    kind: "object",
    ranges: [{ uri: "https://ex.org/Piece", label: {}, term: false }],
    value_kind: null,
    datatype: null,
  })

  it("adds a value field at the end of the top-level group with the suggested kind", () => {
    const next = draft.addField(
      null,
      candidate("count", { value_kind: "number", datatype: "http://www.w3.org/2001/XMLSchema#integer" }),
      "value",
      "g2"
    )
    const added = next.fields.at(-1)!
    expect(added).toMatchObject({
      path: [P("count")],
      value_kind: "number",
      widget: "number",
      group: "g2",
      obligation: "optional",
      datatype: "http://www.w3.org/2001/XMLSchema#integer",
      label: { en: "count" },
    })
    expect(labels(next.topLevelByGroup()[1].fields)).toEqual(["other", "count"])
    expect(draft.fields).toHaveLength(6) // the draft itself is unchanged
  })

  it("adds inside a section after its fields, without a group", () => {
    const next = draft.addField(PART, candidate("weight"), "value")
    expect(labels(next.childrenOf(PART))).toEqual(["partNote", "size", "weight"])
    expect(next.fields.at(-1)!.path).toEqual([P("documents", "https://ex.org/Part"), P("weight")])
    expect(next.fields.at(-1)!.group).toBeUndefined()
  })

  it("a relation becomes a section with its own fields, or a vocabulary term field", () => {
    const withSection = draft.addField(PART, relation, "section")
    const piece = withSection.fields.at(-1)!
    expect(piece).toMatchObject({
      value_kind: "entity",
      target_class: "https://ex.org/Piece",
      widget: "details",
      path: [P("documents", "https://ex.org/Part"), P("hasPiece", "https://ex.org/Piece")],
    })
    const nested = withSection.addField(piece, candidate("pieceNote"), "value")
    expect(labels(nested.childrenOf(piece))).toEqual(["pieceNote"])
    const withTerm = withSection.addField(PART, relation, "term")
    expect(withTerm.fields.at(-1)).toMatchObject({
      value_kind: "concept",
      widget: "picker",
      bindings: [],
      path: [P("documents", "https://ex.org/Part"), P("hasPiece")],
    })
    expect(withTerm.uses(PART, relation.uri)).toBe(true)
  })

  it("offers a section per value class and one term field; ticked relations follow the term class (WP-136)", () => {
    const mixed = {
      ...relation,
      ranges: [
        { uri: "https://ex.org/Piece", label: {}, term: false },
        { uri: "https://ex.org/Kind", label: {}, term: true },
        { uri: "https://ex.org/Other", label: {}, term: true },
      ],
    }
    expect(ProfileDraft.relationPicks(mixed).map((p) => [p.choice, p.range])).toEqual([
      ["section", "https://ex.org/Piece"],
      ["term", "https://ex.org/Kind"],
    ])
    expect(ProfileDraft.relationPicks({ ...relation, ranges: [] }).map((p) => p.choice)).toEqual(["term"])
    expect(ProfileDraft.defaultPick(mixed)).toMatchObject({ choice: "term", range: "https://ex.org/Kind" })
    const terms = (range?: string) => draft.addField(null, mixed, "term", "g1", range).fields.at(-1)
    expect(terms("https://ex.org/Other")).toMatchObject({ value_kind: "concept", target_class: "https://ex.org/Other" })
    expect(terms()).toMatchObject({ target_class: "https://ex.org/Kind" }) // the term class of the value (WP-158 D1)
    expect(draft.addField(null, relation, "term").fields.at(-1)!.target_class).toBeUndefined()
    expect(ProfileDraft.defaultPick(relation)).toMatchObject({ choice: "section", range: "https://ex.org/Piece" })
    expect(ProfileDraft.defaultPick(candidate("count")).choice).toBe("value")
    const second = { ...relation, ranges: [relation.ranges[0], { uri: "https://ex.org/Lot", label: {}, term: false }] }
    expect(draft.addField(null, second, "section", "g1", "https://ex.org/Lot").fields.at(-1)).toMatchObject({
      path: [P("hasPiece", "https://ex.org/Lot")],
      target_class: "https://ex.org/Lot",
    })
  })

  it("a reverse candidate becomes an inverse step named by its reverse name", () => {
    const reverse = { ...relation, reverse: true, reverse_label: { en: "piece of" } }
    const added = draft.addFields(null, [{ property: reverse, choice: "section" }], "g1").fields.at(-1)
    expect(added).toMatchObject({
      path: [{ property: "https://ex.org/hasPiece", inverse: true, class: "https://ex.org/Piece" }],
      label: { en: "piece of" },
    })
    expect(ProfileDraft.labelFor({ ...reverse, reverse_label: {} })).toEqual(relation.label)
  })

  it("adds several picks in order and skips existing paths", () => {
    const next = draft.addFields(PART, [
      { property: candidate("size"), choice: "value" },
      { property: candidate("weight"), choice: "value" },
      { property: relation, choice: "term" },
    ])
    expect(labels(next.childrenOf(PART))).toEqual(["partNote", "size", "weight", "hasPiece"])
  })

  it("changes nothing for an existing path or a section without a value class", () => {
    expect(draft.addField(null, candidate("name"), "value", "g1")).toBe(draft)
    expect(draft.addField(null, { ...relation, ranges: [] }, "section")).toBe(draft)
    expect(draft.uses(null, "https://ex.org/name")).toBe(true)
    expect(draft.uses(PART, "https://ex.org/name")).toBe(false)
  })

  it("shows empty groups only on request", () => {
    const withEmpty = draft.setGroups([...draft.groups, { id: "g3", label: { en: "Three" }, order: 3 }])
    expect(withEmpty.topLevelByGroup().map((g) => g.group?.id)).toEqual(["g1", "g2"])
    expect(withEmpty.topLevelByGroup(true).map((g) => g.group?.id)).toEqual(["g1", "g2", "g3"])
  })
})
