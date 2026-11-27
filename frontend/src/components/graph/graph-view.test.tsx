import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { GraphView } from "@/components/graph/graph-view"
import type { FocusEdge, FocusNode, ShownGraph } from "@/lib/graph-focus"
import { renderWithProviders } from "@/test/render"

// Anna — knows → Ben — knows → Cleo — knows → Dora; Eve stands alone; "Hidden" is left out of the search.
const graph = {
  nodes: ["Anna", "Ben", "Cleo", "Dora", "Eve", "Hidden"].map((label) => ({ id: label.toLowerCase(), label })),
  edges: [
    { source: "anna", target: "ben" },
    { source: "ben", target: "cleo" },
    { source: "cleo", target: "dora" },
  ],
}
const all = () => true
const searchable = (node: FocusNode) => node.id !== "hidden"
const shownList = (shown: ShownGraph<FocusNode, FocusEdge>) => (
  <ul aria-label="shown">
    {shown.nodes.map((n) => (
      <li key={n.id}>{n.id}</li>
    ))}
  </ul>
)
const shown = () =>
  within(screen.getByRole("list", { name: "shown" }))
    .getAllByRole("listitem")
    .map((li) => li.textContent)

function renderView(selected: string | null, onSelect = vi.fn()) {
  renderWithProviders(
    <GraphView
      graph={graph}
      follows={all}
      cap={150}
      selected={selected}
      onSelect={onSelect}
      searchable={searchable}
      truncated="too many"
    >
      {shownList}
    </GraphView>
  )
  return onSelect
}

const search = async (text: string) => {
  await userEvent.type(screen.getByRole("combobox", { name: "Find in the graph" }), text)
}

describe("GraphView (WP-178)", () => {
  it("starts focused on the selected node with its neighbours; depth 2 adds the next ring", async () => {
    renderView("ben")
    expect(shown()).toEqual(["anna", "ben", "cleo"])
    await userEvent.click(screen.getByRole("button", { name: "2 steps" }))
    expect(shown()).toEqual(["anna", "ben", "cleo", "dora"])
    expect(screen.getByRole("button", { name: "2 steps" })).toHaveAttribute("aria-pressed", "true")
  })

  it("shares the steps selector of the documentation graph: 3 steps and All (WP-234 D4)", async () => {
    renderView("anna")
    await userEvent.click(screen.getByRole("button", { name: "3 steps" }))
    expect(shown()).toEqual(["anna", "ben", "cleo", "dora"])
    await userEvent.click(screen.getByRole("button", { name: "1 step" }))
    expect(shown()).toEqual(["anna", "ben"])
    await userEvent.click(screen.getByRole("button", { name: "All" }))
    expect(shown()).toEqual(["anna", "ben", "cleo", "dora"])
  })

  it("shows everything without a selection, and no focus controls", () => {
    renderView(null)
    expect(shown()).toEqual(["anna", "ben", "cleo", "dora", "eve", "hidden"])
    expect(screen.queryByRole("navigation", { name: "Earlier focuses" })).toBeNull()
  })

  it("jumps to a search hit: focuses and selects it; Enter picks the first hit", async () => {
    const onSelect = renderView(null)
    await search("cl")
    await userEvent.click(screen.getByRole("option", { name: "Cleo" }))
    expect(onSelect).toHaveBeenCalledWith("cleo")
    expect(shown()).toEqual(["ben", "cleo", "dora"])

    await search("eve{Enter}")
    expect(onSelect).toHaveBeenLastCalledWith("eve")
    expect(shown()).toEqual(["eve"])
  })

  it("finds only the nodes the caller lets it search", async () => {
    renderView(null)
    await search("hid")
    expect(screen.queryByRole("option", { name: "Hidden" })).toBeNull()
    expect(screen.getByText("Nothing found.")).toBeInTheDocument()
  })

  it("leads back through earlier focuses and leaves the focus on “show the whole graph”", async () => {
    renderView("anna")
    await search("dora{Enter}")
    expect(shown()).toEqual(["cleo", "dora"])
    const trail = screen.getByRole("navigation", { name: "Earlier focuses" })
    expect(within(trail).getByText("Dora")).toHaveAttribute("aria-current", "page")
    await userEvent.click(within(trail).getByRole("button", { name: "Anna" }))
    expect(shown()).toEqual(["anna", "ben"])
    expect(within(trail).queryByText("Dora")).toBeNull()

    await userEvent.click(screen.getByRole("button", { name: "Show the whole graph" }))
    expect(shown()).toHaveLength(6)
  })

  it("says so when the cap leaves nodes out", () => {
    renderWithProviders(
      <GraphView
        graph={graph}
        follows={all}
        cap={2}
        selected={null}
        onSelect={vi.fn()}
        searchable={searchable}
        truncated="too many"
      >
        {shownList}
      </GraphView>
    )
    expect(screen.getByRole("status")).toHaveTextContent("too many")
    expect(shown()).toEqual(["anna", "ben"])
  })
})

describe("GraphView side panel (WP-236)", () => {
  it("lists the groups it is given; a pick focuses the node and selects it", async () => {
    const onSelect = vi.fn()
    renderWithProviders(
      <GraphView
        graph={graph}
        follows={all}
        cap={150}
        selected={null}
        onSelect={onSelect}
        searchable={searchable}
        truncated="too many"
        panel={{
          view: "test",
          groups: [{ id: "g", label: "People", count: 2, items: [graph.nodes[1], graph.nodes[3]] }],
        }}
      >
        {shownList}
      </GraphView>
    )
    await userEvent.click(screen.getByRole("button", { name: "List" }))
    await userEvent.click(screen.getByRole("button", { name: "People (2)" }))
    await userEvent.click(screen.getByRole("button", { name: "Dora" }))
    expect(onSelect).toHaveBeenCalledWith("dora")
    expect(shown()).toEqual(["cleo", "dora"])
  })
})
