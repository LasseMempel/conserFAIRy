import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { getResource, listResources, registryProperties, resourceTree } from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { projectFixture } from "@/test/fixtures"
import { findClassGraph, switchModelView } from "@/test/graph"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const resource = (local_id: string, type: string, data: Record<string, unknown>): ResourceOut => ({
  local_id,
  type,
  uri: null,
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "t1",
  data,
})
// Thing > Actor > Person; Thing > Event; Person —carried out→ Event; Event —took place at→ E53_Place (outside the project).
let classes: { local_id: string; label: string; parent: string | null; status: string }[]
const objects = [
  resource("carried", "owl:ObjectProperty", {
    label: { en: "carried out" },
    domain: [{ ref: "person" }],
    range: [{ ref: "event" }],
  }),
  resource("place", "owl:ObjectProperty", {
    label: { en: "took place at" },
    domain: [{ ref: "event" }],
    range: [{ uri: "http://www.cidoc-crm.org/cidoc-crm/E53_Place" }],
  }),
]
let datatypes: ResourceOut[]
/** The classes as the class list (`listResources`) sends them, parents as `subClassOf`. */
const classRows = () =>
  classes.map((c) => ({
    ...resource(c.local_id, "owl:Class", {
      label: { en: c.label },
      ...(c.parent ? { subClassOf: [{ ref: c.parent }] } : {}),
    }),
    status: c.status,
  }))
const project = projectFixture({ slug: "onto", origin: "new" })

// jsdom does not lay out SVG; React Flow measures edge labels with getBBox (ResizeObserver is stubbed in `src/test/setup.ts`).
beforeAll(() => {
  const svg = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect }
  svg.getBBox ??= () => ({ x: 0, y: 0, width: 40, height: 12 }) as DOMRect
})

beforeEach(() => {
  datatypes = [resource("name", "owl:DatatypeProperty", { label: { en: "has name" }, domain: [{ ref: "person" }] })]
  classes = [
    { local_id: "thing", label: "Thing", parent: null, status: "active" },
    { local_id: "actor", label: "Actor", parent: "thing", status: "active" },
    { local_id: "person", label: "Person", parent: "actor", status: "active" },
    { local_id: "event", label: "Event", parent: "thing", status: "active" },
  ]
  vi.mocked(resourceTree).mockImplementation(async () => ({ data: classes }) as never)
  vi.mocked(listResources).mockImplementation(async ({ query }) => {
    const items = query?.type === "owl:ObjectProperty" ? objects : query?.type === "owl:Class" ? classRows() : datatypes
    return { data: { count: items.length, items } } as never
  })
  vi.mocked(registryProperties).mockResolvedValue({ data: [] } as never)
  vi.mocked(getResource).mockImplementation(
    async ({ query }) =>
      ({
        data: resource(query.local_id, "owl:Class", {
          label: { en: classes.find((c) => c.local_id === query.local_id)?.label },
        }),
      }) as never
  )
})

afterEach(() => window.localStorage.clear())

// An open detail panel is modal, so the graph behind it is hidden from the accessibility tree: queries pass `hidden`.
const hidden = { hidden: true }
const graph = findClassGraph
const node = async (name: string | RegExp) => within(await graph()).findByRole("button", { name, ...hidden })
const noNode = async (name: string | RegExp) => within(await graph()).queryByRole("button", { name, ...hidden })

describe("ClassBrowser graph view (WP-054)", () => {
  it("shows the whole graph without a selection by default, no class tree; an old stored view is ignored (WP-226 D2)", async () => {
    window.localStorage.setItem("conserfairy:view:classes:onto", "list")
    renderWithProviders(<ClassBrowser project={project} />)
    expect(await node("Thing")).toBeInTheDocument()
    expect(await node("Event")).toBeInTheDocument()
    expect(await node("Person")).toBeInTheDocument()
    expect(screen.queryByRole("table", { name: "Classes", ...hidden })).toBeNull()
    expect(screen.queryByRole("tree", hidden)).not.toBeInTheDocument()
  })

  it("focuses the selected class with the classes its relations reach, not its parents; a node click opens its details", async () => {
    const { router } = renderWithProviders(<ClassBrowser project={project} />, { route: "/?item=person" })
    const region = await graph()
    expect(await node("Event")).toBeInTheDocument()
    expect(within(region).getByText("carried out")).toBeInTheDocument()
    expect(within(region).getByText("has name")).toBeInTheDocument()
    expect(await noNode("Actor")).not.toBeInTheDocument()
    expect(await noNode("Thing")).not.toBeInTheDocument()

    fireEvent.click(await node("Event"))
    expect(router.state.location.search).toBe("?item=event")
    await waitFor(() =>
      expect(getResource).toHaveBeenCalledWith(expect.objectContaining({ query: { local_id: "event" } }))
    )
  })

  it("jumps to a searched class: focuses and selects it; foreign targets stay muted and are not found", async () => {
    const { router } = renderWithProviders(<ClassBrowser project={project} />)
    const search = await screen.findByRole("combobox", { name: "Find in the graph" })
    await userEvent.type(search, "E53")
    expect(screen.queryByRole("option", { name: "E53_Place" })).toBeNull()
    await userEvent.clear(search)
    await userEvent.type(search, "Eve")
    await userEvent.click(screen.getByRole("option", { name: "Event" }))
    expect(router.state.location.search).toBe("?item=event")
    const region = await graph()
    expect(await node("Person")).toBeInTheDocument()
    expect(within(region).getByText("E53_Place")).toBeInTheDocument()
    expect(await noNode("E53_Place")).not.toBeInTheDocument()
    expect(await noNode("Thing")).not.toBeInTheDocument()
    const trail = screen.getByRole("navigation", { name: "Earlier focuses", ...hidden })
    expect(within(trail).getByText("Event")).toHaveAttribute("aria-current", "page")
    await waitFor(() =>
      expect(getResource).toHaveBeenCalledWith(expect.objectContaining({ query: { local_id: "event" } }))
    )
  })

  it("re-renders from the shared caches after a write, without new kinds of requests", async () => {
    const { queryClient } = renderWithProviders(<ClassBrowser project={project} />)
    expect(await node("Person")).toBeInTheDocument()
    classes = [...classes, { local_id: "group", label: "Group", parent: "actor", status: "active" }]
    await queryClient.invalidateQueries()
    expect(await node("Group")).toBeInTheDocument()
    const types = vi.mocked(listResources).mock.calls.map(([o]) => o.query?.type)
    expect(new Set(types)).toEqual(new Set(["owl:ObjectProperty", "owl:DatatypeProperty", "owl:Class"]))
  })

  it("renders at most 150 classes of an ontology with 500", async () => {
    classes = [
      { local_id: "root", label: "Root", parent: null, status: "active" },
      ...Array.from({ length: 499 }, (_, i) => ({
        local_id: `c${i}`,
        label: `Class ${i}`,
        parent: "root",
        status: "active",
      })),
    ]
    const { container } = renderWithProviders(<ClassBrowser project={project} />)
    // The table lists all 500 as well, so the first render takes longer (as for the lazy graph, Q162).
    expect(await screen.findByText(/Only 150 classes are shown/, {}, { timeout: 15_000 })).toBeInTheDocument()
    expect(container.querySelectorAll(".react-flow__node")).toHaveLength(150)
  }, 20_000) // took 14 s in a loaded full run; the default 5 s test timeout cut off the wait

  it("wraps a long class name to two lines inside a rounded node (WP-127)", async () => {
    classes[0] = { ...classes[0], label: "Konservierungs- und Restaurierungsmaßnahme" }
    renderWithProviders(<ClassBrowser project={project} />)
    const label = await node("Konservierungs- und Restaurierungsmaßnahme")
    expect(label).toHaveClass("line-clamp-2", "break-words")
    expect(label).not.toHaveClass("truncate")
    const box = label.closest("[data-testid=class-node]")!
    expect(box).toHaveClass("overflow-hidden", "rounded-2xl")
    // The node is laid out for two label lines (`nodeHeight`), so the wrapped label stays inside it.
    expect(parseFloat((box.closest(".react-flow__node") as HTMLElement).style.height)).toBeGreaterThanOrEqual(58)
  })
})

describe("what the class views leave out (WP-128)", () => {
  const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
  const toggle = (name: string) => screen.findByRole("checkbox", { name, ...hidden })

  it("hides classes no longer in use in graph and table until the switch is on, remembered per project", async () => {
    classes.push({ local_id: "old", label: "Old event", parent: null, status: "deprecated" })
    renderWithProviders(<ClassBrowser project={project} />)
    expect(await node("Event")).toBeInTheDocument()
    expect(await noNode("Old event")).not.toBeInTheDocument()
    switchModelView("Table")
    expect(screen.queryByRole("button", { name: "Old event", ...hidden })).toBeNull()
    switchModelView("Graph")
    fireEvent.click(await toggle("Show entries no longer in use"))
    expect(await node("Old event")).toBeInTheDocument()
    switchModelView("Table")
    const table = screen.getByRole("table", { name: "Classes", ...hidden })
    expect(within(table).getByRole("button", { name: "Old event", ...hidden })).toBeInTheDocument()
    expect(window.localStorage.getItem("conserfairy:view:deprecated:onto")).toBe("show")
  })

  it("ends the selection of a class that the switch hides", async () => {
    classes.push({ local_id: "old", label: "Old event", parent: null, status: "deprecated" })
    window.localStorage.setItem("conserfairy:view:deprecated:onto", "show")
    const { router } = renderWithProviders(<ClassBrowser project={project} />, { route: "/?item=old" })
    fireEvent.click(await toggle("Show entries no longer in use"))
    await waitFor(() => expect(router.state.location.search).toBe(""))
  })

  it("lists properties without “applies to” below the graph, each opening its detail", async () => {
    datatypes.push(resource("note", "owl:DatatypeProperty", { label: { en: "note" } }))
    const { router } = renderWithProviders(<ClassBrowser project={project} />)
    const list = await screen.findByRole("region", { name: "For every kind of thing", ...hidden })
    expect(within(await graph()).queryByText("note")).toBeNull()
    fireEvent.click(within(list).getByRole("button", { name: "note", ...hidden }))
    expect(router.state.location.search).toBe("?item=note")
  })

  it("hides the classes of built-on data models that are only parents by default; one the model uses is drawn (WP-193 D4)", async () => {
    const reusing = {
      ...projectFixture({ slug: "onto", origin: "reused" }),
      imports: [{ project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" } }],
    }
    classes = [
      { local_id: `${CRM}E77`, label: "Persistent Item", parent: null, status: "active" },
      { local_id: `${CRM}E53`, label: "Place", parent: `${CRM}E77`, status: "active" },
      { local_id: "thing", label: "Thing", parent: `${CRM}E77`, status: "active" },
      { local_id: "event", label: "Event", parent: "thing", status: "active" },
    ]
    objects[1] = { ...objects[1], data: { ...objects[1].data, range: [{ uri: `${CRM}E53` }] } }
    renderWithProviders(<ClassBrowser project={reusing} />)
    const region = await graph()
    expect(await node("Thing")).toBeInTheDocument()
    const place = (await node("Place")).closest("[data-testid=class-node]") as HTMLElement
    expect(
      within(place).getByRole("img", { name: "class of a data model this one builds on (read-only)", ...hidden })
    ).toBeTruthy()
    expect(within(region).queryByText("Persistent Item")).toBeNull()
    const legend = screen.getByLabelText("Legend")
    expect(within(legend).getByText("class of a data model this one builds on (read-only)")).toBeInTheDocument()

    fireEvent.click(await toggle("Show classes of the data models this builds on"))
    expect(await node("Persistent Item")).toBeInTheDocument()
    expect(window.localStorage.getItem("conserfairy:view:foreign:onto")).toBe("show")
  })

  it("offers the switch for built-on data models only where the ontology builds on one", async () => {
    renderWithProviders(<ClassBrowser project={project} />)
    expect(await toggle("Show entries no longer in use")).toBeInTheDocument()
    expect(
      screen.queryByRole("checkbox", { name: "Show classes of the data models this builds on", ...hidden })
    ).toBeNull()
  })
})

describe("ClassBrowser graph side panel (WP-236)", () => {
  const reusing = {
    ...projectFixture({ slug: "onto", origin: "reused" }),
    imports: [{ project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" } }],
  }

  it("lists own classes and the built-on model with its count; picking one focuses and selects it", async () => {
    classes = [
      { local_id: "http://crm/E53", label: "Place", parent: null, status: "active" },
      { local_id: "thing", label: "Thing", parent: null, status: "active" },
      { local_id: "event", label: "Event", parent: "thing", status: "active" },
    ]
    const { router } = renderWithProviders(<ClassBrowser project={reusing} />)
    await graph()
    await userEvent.click(screen.getByRole("button", { name: "List" }))
    const panel = screen.getByRole("complementary", { name: "List of the graph" })
    expect(within(panel).getByRole("button", { name: "This data model (2)" })).toBeInTheDocument()
    expect(within(panel).getByRole("button", { name: "CIDOC CRM (1)" })).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole("button", { name: "This data model (2)" }))
    await userEvent.click(within(panel).getByRole("button", { name: "Event" }))
    expect(router.state.location.search).toBe("?item=event")
    expect(within(panel).getByRole("button", { name: "Event" })).toHaveAttribute("aria-current", "true")
  })

  it("shows no technical text in the panel", async () => {
    renderWithProviders(<ClassBrowser project={project} />)
    await graph()
    await userEvent.click(screen.getByRole("button", { name: "List" }))
    const panel = screen.getByRole("complementary", { name: "List of the graph" })
    expect(panel.textContent).not.toMatch(/https?:|owl:|rdf|IRI|URI/i)
  })
})
