import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ResourceTree } from "@/components/resources/resource-tree"
import { buildTree } from "@/lib/tree"
import { renderWithProviders } from "@/test/render"

const TREE = buildTree([
  { local_id: "R", label: "Werkstoffe", parent: null, status: "active" },
  { local_id: "M", label: "Metall", parent: "R", status: "active" },
  { local_id: "E", label: "Eisen", parent: "M", status: "deprecated" },
  { local_id: "H", label: "Holz", parent: "R", status: "active" },
])

describe("ResourceTree", () => {
  it("renders collapsed and loads children on expand", () => {
    renderWithProviders(<ResourceTree tree={TREE} selected={null} onSelect={vi.fn()} label="Concepts" />)
    expect(screen.getByRole("button", { name: "Werkstoffe" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Metall" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Expand" }))
    expect(screen.getByRole("button", { name: "Metall" })).toBeInTheDocument()
    expect(screen.getByRole("treeitem", { name: /Werkstoffe/ })).toHaveAttribute("aria-expanded", "true")
  })

  it("filters to matches with their path and marks deprecated nodes", () => {
    renderWithProviders(<ResourceTree tree={TREE} selected={null} onSelect={vi.fn()} label="Concepts" />)
    fireEvent.change(screen.getByLabelText("Filter the tree…"), { target: { value: "eis" } })
    expect(screen.getByText("1 matches")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Eisen" })).toHaveClass("line-through")
    expect(screen.getByRole("button", { name: "Metall" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Holz" })).toBeNull()
  })

  it("selects a node", () => {
    const onSelect = vi.fn()
    renderWithProviders(<ResourceTree tree={TREE} selected="R" onSelect={onSelect} label="Concepts" />)
    fireEvent.click(screen.getByRole("button", { name: "Werkstoffe" }))
    expect(onSelect).toHaveBeenCalledWith("R")
    expect(screen.getByRole("treeitem", { name: /Werkstoffe/ })).toHaveAttribute("aria-selected", "true")
  })
})
