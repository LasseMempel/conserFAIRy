import { describe, expect, it } from "vitest"
import i18n from "@/i18n"
import { needsAlert, toProblem, translateCode, withoutFields } from "@/lib/api-errors"

const TWICE = {
  detail: "Import rejected.",
  code: "import.rejected",
  params: {},
  errors: ["https://example.org/c prefLabel: more than one value in language 'de'"],
  items: [
    {
      code: "skos.pref_label_twice",
      params: { label: { de: "Riss", en: "crack" }, lang: "de" },
      text: "https://example.org/c prefLabel: more than one value in language 'de'",
    },
  ],
}

describe("toProblem", () => {
  it("reads service errors without a code as before", () => {
    expect(toProblem({ detail: "Import the ontology first.", errors: ["No ontology"] })).toEqual({
      message: "Import the ontology first.",
      details: ["No ontology"],
      fields: {},
      technical: [],
    })
  })

  it("maps validation errors to fields", () => {
    const problem = toProblem({
      detail: [
        { loc: ["body", "payload", "slug"], msg: "reserved" },
        { loc: [], msg: "other" },
      ],
    })
    expect(problem.fields).toEqual({ slug: "reserved" })
    expect(problem.details).toEqual(["other"])
  })

  it("ignores unknown bodies", () => {
    expect(toProblem("<html>413</html>")).toEqual({ message: null, details: [], fields: {}, technical: [] })
    expect(toProblem(new Error("network")).message).toBeNull()
  })

  it("moves field errors a form does not show into the details", () => {
    const problem = toProblem({
      detail: [
        { loc: ["body", "payload", "slug"], msg: "reserved" },
        { loc: ["body", "payload", "title", "de"], msg: "too long" },
      ],
    })
    expect(withoutFields(problem, ["slug"])).toEqual({
      message: null,
      details: ["de: too long"],
      fields: { slug: "reserved" },
      technical: [],
    })
  })

  it("puts a service error with a field at that field (Q39)", () => {
    expect(toProblem({ detail: "Slug 'kur' is already taken.", field: "slug" })).toEqual({
      message: null,
      details: [],
      fields: { slug: "Slug 'kur' is already taken." },
      technical: [],
    })
    expect(
      toProblem({ detail: "No namespace found.", errors: ["Give the namespace."], field: "namespace" }).fields
    ).toEqual({ namespace: "No namespace found. Give the namespace." })
  })

  it("needs an alert unless everything is shown at inputs", () => {
    expect(needsAlert(toProblem({ detail: "x", field: "slug" }))).toBe(false)
    expect(needsAlert(toProblem({ detail: "Released projects cannot be deleted." }))).toBe(true)
    expect(needsAlert(toProblem("<html>502</html>"))).toBe(true)
  })
})

describe("toProblem with codes (ADR-0027)", () => {
  it("translates the code and the items; the server text goes to the technical details", async () => {
    await i18n.changeLanguage("de")
    expect(toProblem(TWICE)).toEqual({
      message:
        "Die Datei wurde nicht importiert. Bitte korrigieren Sie diese Punkte in der Datei und versuchen Sie es erneut:",
      details: ["Der Begriff „Riss“ hat zwei Vorzugsbenennungen auf Deutsch."],
      fields: {},
      technical: ["Import rejected.", "https://example.org/c prefLabel: more than one value in language 'de'"],
    })
    await i18n.changeLanguage("en")
    expect(toProblem(TWICE).details).toEqual(["The term “crack” has two preferred terms in German."])
  })

  it("keeps the text of an item without a code in the default view, so no message is lost", () => {
    const problem = toProblem({
      ...TWICE,
      items: [...TWICE.items, { code: null, params: {}, text: "x: broader: not a concept" }],
    })
    expect(problem.details[1]).toBe("x: broader: not a concept")
    expect(problem.technical).not.toContain("x: broader: not a concept")
  })

  it("shows the generic sentence for a code this UI does not know", () => {
    const problem = toProblem({ detail: "Something new.", code: "future.case", params: {} })
    expect(problem.message).toBe("Something went wrong. Please try again.")
    expect(problem.technical).toEqual(["Something new."])
  })

  it("puts a coded error with a field at that field", () => {
    expect(
      toProblem({
        detail: "Slug 'kur' is already taken.",
        field: "slug",
        code: "project.slug_taken",
        params: { slug: "kur" },
      }).fields
    ).toEqual({ slug: "The short name “kur” is already taken." })
  })

  it("prefixes items about a named thing", () => {
    expect(translateCode("text.invisible_characters", { subject: { en: "Crack" }, field: "prefLabel.en" })).toBe(
      "“Crack”: The text contains invisible characters (such as text direction marks or zero-width spaces)."
    )
  })

  it("translates request validation by its type (ninja shape)", () => {
    const problem = toProblem({
      detail: [
        {
          type: "text.control_characters",
          loc: ["body", "payload", "title"],
          msg: "control characters are not allowed",
          ctx: {},
        },
        {
          type: "string_too_long",
          loc: ["body", "payload", "slug"],
          msg: "String should have at most 40 characters",
          ctx: { max_length: 40 },
        },
        { type: "missing", loc: [], msg: "Field required" },
        { type: "literal_error", loc: ["form", "mode"], msg: "Input should be 'frozen'" },
      ],
    })
    expect(problem.fields).toEqual({
      title: "The text contains control characters.",
      slug: "The text is too long (at most 40 characters).",
      mode: "Input should be 'frozen'",
    })
    expect(problem.details).toEqual(["A required value is missing."])
    expect(problem.technical).toEqual([
      "control characters are not allowed",
      "String should have at most 40 characters",
      "Field required",
    ])
  })
})
