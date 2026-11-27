import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FocusControls } from "@/components/graph/focus-bar"
import { GraphFrame } from "@/components/graph/graph-frame"
import { GraphPanel, type PanelGroup } from "@/components/graph/graph-panel"
import { SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { renderWithProviders } from "@/test/render"

const people = Array.from({ length: 25 }, (_, i) => ({ id: `p${i}`, label: `Person ${i + 1}` }))
const groups = (onOpen = vi.fn()): PanelGroup[] => [
  { id: "people", label: "People", count: 25, items: people, onOpen },
  { id: "places", label: "Places", count: 2, items: undefined },
]

const focus: FocusControls = { current: null, trail: [], depth: 1, setDepth: () => {}, focus: () => {} }

function SidebarState() {
  const { open } = useSidebar()
  return <output aria-label="sidebar">{open ? "open" : "closed"}</output>
}

/** A page with the graph; "Leave" takes the graph away as another page would. */
function Page() {
  const [shown, setShown] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setShown(false)}>
        Leave
      </button>
      {shown && (
        <GraphFrame
          focus={focus}
          search={<input aria-label="search" />}
          truncated={null}
          canvasKey="k"
          panel={{
            view: "test",
            render: (search) => <GraphPanel search={search} groups={groups()} selected={null} onPick={() => {}} />,
          }}
        >
          <div>canvas</div>
        </GraphFrame>
      )}
    </>
  )
}

function renderFrame({ sidebarOpen = true }: { sidebarOpen?: boolean } = {}) {
  return renderWithProviders(
    <SidebarProvider defaultOpen={sidebarOpen}>
      <SidebarTrigger aria-label="Toggle the app sidebar" />
      <SidebarState />
      <Page />
    </SidebarProvider>
  )
}

const sidebar = () => screen.getByRole("status", { name: "sidebar" })
const list = () => screen.getByRole("button", { name: "List" })
const panel = () => screen.queryByRole("complementary", { name: "List of the graph" })

beforeEach(() => {
  window.localStorage.clear()
  document.cookie = "sidebar_state=; path=/; max-age=0"
})

describe("GraphPanel (WP-235)", () => {
  it("shows the groups collapsed with their counts, loads one when opened, 20 items then show more, a pick selects", async () => {
    const onOpen = vi.fn()
    const onPick = vi.fn()
    renderWithProviders(
      <GraphPanel search={null} groups={groups(onOpen)} selected="p1" onPick={onPick}>
        <span>switches</span>
      </GraphPanel>
    )
    const aside = screen.getByRole("complementary", { name: "List of the graph" })
    expect(within(aside).getByRole("button", { name: "Places (2)" })).toBeInTheDocument()
    expect(within(aside).queryByRole("button", { name: "Person 1" })).toBeNull()
    await userEvent.click(within(aside).getByRole("button", { name: "People (25)" }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(within(aside).getByRole("button", { name: "Person 20" })).toBeInTheDocument()
    expect(within(aside).queryByRole("button", { name: "Person 21" })).toBeNull()
    expect(within(aside).getByRole("button", { name: "Person 2" })).toHaveAttribute("aria-current", "true")
    await userEvent.click(within(aside).getByRole("button", { name: "Show 5 more" }))
    expect(within(aside).getByRole("button", { name: "Person 25" })).toBeInTheDocument()
    await userEvent.click(within(aside).getByRole("button", { name: "Person 25" }))
    expect(onPick).toHaveBeenCalledWith("p24")
  })

  it("offers an eye toggle only for groups that can be hidden; it shows whether the group is hidden", async () => {
    const onToggleHidden = vi.fn()
    const hideable = [{ id: "people", label: "People", count: 1, items: [], hidden: true, onToggleHidden }]
    renderWithProviders(<GraphPanel search={null} groups={hideable} selected={null} onPick={() => {}} />)
    const eye = screen.getByRole("button", { name: "Hide People in the graph" })
    expect(eye).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(eye)
    expect(onToggleHidden).toHaveBeenCalledTimes(1)
  })
})

describe("GraphFrame with a panel (WP-235)", () => {
  it("is closed at first; List opens it with the search inside, and the choice is remembered (D1)", async () => {
    const { unmount } = renderFrame()
    expect(panel()).toBeNull()
    expect(screen.getByRole("textbox", { name: "search" })).toBeInTheDocument()
    await userEvent.click(list())
    expect(within(panel()!).getByRole("textbox", { name: "search" })).toBeInTheDocument()
    expect(screen.getAllByRole("textbox", { name: "search" })).toHaveLength(1)
    expect(list()).toHaveAttribute("aria-pressed", "true")
    unmount()

    renderFrame()
    expect(panel()).not.toBeNull()
  })

  it("closes the app sidebar while open and restores it, without writing the sidebar cookie (D2)", async () => {
    renderFrame()
    expect(sidebar()).toHaveTextContent("open")
    await userEvent.click(list())
    expect(sidebar()).toHaveTextContent("closed")
    await userEvent.click(list())
    expect(sidebar()).toHaveTextContent("open")
    expect(document.cookie).not.toContain("sidebar_state")
  })

  it("leaves a closed app sidebar closed; the header toggle keeps working while the panel is open", async () => {
    const { unmount } = renderFrame({ sidebarOpen: false })
    await userEvent.click(list())
    await userEvent.click(list())
    expect(sidebar()).toHaveTextContent("closed")
    unmount()

    renderFrame()
    await userEvent.click(list())
    await userEvent.click(screen.getByRole("button", { name: "Toggle the app sidebar" }))
    expect(sidebar()).toHaveTextContent("open")
  })

  it("an app sidebar closed by an open panel comes back when the graph leaves the page", async () => {
    renderFrame()
    await userEvent.click(list())
    expect(sidebar()).toHaveTextContent("closed")
    await userEvent.click(screen.getByRole("button", { name: "Leave" }))
    expect(sidebar()).toHaveTextContent("open")
    expect(document.cookie).not.toContain("sidebar_state")
  })
})
