import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { EdgeDialog } from "@/components/ontology/graph-dialogs"
import type { GraphEdge } from "@/lib/ontology-graph"
import { renderWithProviders } from "@/test/render"

const edge = (reverse: string | null): GraphEdge => ({
  id: "relation:made_by:Sausage>Factory",
  source: "Sausage",
  target: "Factory",
  kind: "relation",
  label: "made by / made",
  property: "made_by",
  askEnd: false,
  reverse,
})
const confirm = (reverse: string | null) => {
  renderWithProviders(
    <EdgeDialog
      edge={edge(reverse)}
      source="Sausage"
      target="Factory"
      onRemove={vi.fn()}
      onOpen={vi.fn()}
      onClose={vi.fn()}
    />
  )
  fireEvent.click(screen.getByRole("button", { name: "Remove…" }))
}

describe("removing a pair edge (WP-150)", () => {
  it("names the reverse property that changes too", () => {
    confirm("made")
    expect(screen.getByText("The reverse name “made” changes too.")).toBeInTheDocument()
  })

  it("says nothing extra for a relation without a reverse", () => {
    confirm(null)
    expect(screen.queryByText(/reverse name/)).toBeNull()
  })
})
