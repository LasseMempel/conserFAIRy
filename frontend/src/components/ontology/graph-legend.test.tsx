import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { GraphLegend } from "@/components/ontology/graph-legend"
import { renderWithProviders } from "@/test/render"

const OWN = "class of this data model"
const TERM = "kind of term (its entries are terms from a vocabulary)"
const BUILT_ON = "class of a data model this one builds on (read-only)"
const FOREIGN = "class outside this data model (not opened here)"

describe("GraphLegend (WP-193)", () => {
  it("names both kinds of lines and every kind of class the graph has, in a fixed order", () => {
    renderWithProviders(<GraphLegend kinds={new Set(["foreign", "own", "term", "builtOn"])} />)
    const terms = within(screen.getByLabelText("Legend"))
      .getAllByRole("definition")
      .map((dd) => dd.textContent)
    expect(terms).toEqual([
      "is a kind of (subclass to superclass)",
      "relation (object property, from domain to range)",
      OWN,
      TERM,
      BUILT_ON,
      FOREIGN,
    ])
  })

  it("leaves out kinds the graph does not have", () => {
    renderWithProviders(<GraphLegend kinds={new Set(["own"])} />)
    const legend = screen.getByLabelText("Legend")
    expect(within(legend).getByText(OWN)).toBeInTheDocument()
    expect(within(legend).queryByText(TERM)).toBeNull()
    expect(within(legend).queryByText(FOREIGN)).toBeNull()
  })

  it("tells term classes and built-on classes apart by icon, not by colour alone", () => {
    renderWithProviders(<GraphLegend kinds={new Set(["term", "builtOn"])} />)
    const legend = screen.getByLabelText("Legend")
    expect(within(legend).getByRole("img", { name: TERM, hidden: true })).toBeTruthy()
    expect(within(legend).getByRole("img", { name: BUILT_ON, hidden: true })).toBeTruthy()
  })
})
