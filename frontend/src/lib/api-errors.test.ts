import { describe, expect, it } from "vitest"
import { toProblem } from "@/lib/api-errors"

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
})
