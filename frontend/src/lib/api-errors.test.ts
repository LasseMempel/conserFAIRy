import { describe, expect, it } from "vitest"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"

describe("toProblem", () => {
  it("reads service errors", () => {
    expect(toProblem({ detail: "Import the ontology first.", errors: ["No ontology"] })).toEqual({
      message: "Import the ontology first.", details: ["No ontology"], fields: {},
    })
  })

  it("maps validation errors to fields", () => {
    const problem = toProblem({ detail: [{ loc: ["body", "payload", "slug"], msg: "reserved" }, { loc: [], msg: "other" }] })
    expect(problem.fields).toEqual({ slug: "reserved" })
    expect(problem.details).toEqual(["other"])
  })

  it("ignores unknown bodies", () => {
    expect(toProblem("<html>413</html>")).toEqual({ message: null, details: [], fields: {} })
    expect(toProblem(new Error("network")).message).toBeNull()
  })

  it("moves field errors a form does not show into the details", () => {
    const problem = toProblem({ detail: [{ loc: ["body", "payload", "slug"], msg: "reserved" }, { loc: ["body", "payload", "title", "de"], msg: "too long" }] })
    expect(withoutFields(problem, ["slug"])).toEqual({ message: null, details: ["de: too long"], fields: { slug: "reserved" } })
  })

  it("puts a service error with a field at that field (Q39)", () => {
    expect(toProblem({ detail: "Slug 'kur' is already taken.", field: "slug" })).toEqual({
      message: null, details: [], fields: { slug: "Slug 'kur' is already taken." },
    })
    expect(toProblem({ detail: "No namespace found.", errors: ["Give the namespace."], field: "namespace" }).fields)
      .toEqual({ namespace: "No namespace found. Give the namespace." })
  })

  it("needs an alert unless everything is shown at inputs", () => {
    expect(needsAlert(toProblem({ detail: "x", field: "slug" }))).toBe(false)
    expect(needsAlert(toProblem({ detail: "Released projects cannot be deleted." }))).toBe(true)
    expect(needsAlert(toProblem("<html>502</html>"))).toBe(true)
  })
})
