import { describe, expect, it } from "vitest"
import { shownRows } from "@/lib/entry-table"

type Row = { label: string; parents: string }
const rows: Row[] = [
  { label: "Objekt", parents: "Human-Made Object" },
  { label: "Akteur", parents: "" },
  { label: "Maßnahme", parents: "Activity" },
]
const columns = { label: (r: Row) => r.label, kindOf: (r: Row) => r.parents }
const labels = (list: Row[]) => list.map((r) => r.label)

describe("shownRows (WP-129)", () => {
  it("keeps the order without a sort, sorts A–Z and Z–A by any column", () => {
    expect(labels(shownRows(rows, columns, "", { sort: null, missing: null }, "de"))).toEqual([
      "Objekt",
      "Akteur",
      "Maßnahme",
    ])
    expect(labels(shownRows(rows, columns, "", { sort: "label", missing: null }, "de"))).toEqual([
      "Akteur",
      "Maßnahme",
      "Objekt",
    ])
    expect(labels(shownRows(rows, columns, "", { sort: "-kindOf", missing: null }, "de"))).toEqual([
      "Objekt",
      "Maßnahme",
      "Akteur",
    ])
  })

  it("finds rows by label or by a parent's name, and only those without parents", () => {
    expect(labels(shownRows(rows, columns, "human", { sort: null, missing: null }, "de"))).toEqual(["Objekt"])
    expect(labels(shownRows(rows, columns, "", { sort: null, missing: "kindOf" }, "de"))).toEqual(["Akteur"])
  })
})
