import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
  getProject,
  getRelease,
  getResource,
  listReleases,
  listResources,
  registryProperties,
  resourceTree,
} from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { ReleaseList } from "@/components/project/release-list"
import { projectFixture } from "@/test/fixtures"
import { findClassGraph, storeModelView, switchModelView } from "@/test/graph"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const OTHER = "https://example.org/other/X1_Thing"
const TECHNICAL = /https?:|www\.|crm:|\b[EP]\d+\b|E\d+_|owl|rdfs/i
const IMPORT = { project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" } }
const project = { ...projectFixture({ slug: "kur", origin: "reused", role: "editor" }), imports: [IMPORT] }

const cls = (local_id: string, label: string, subClassOf?: unknown[]): ResourceOut => ({
  local_id,
  type: "owl:Class",
  uri: null,
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "t1",
  data: { label: { en: label }, ...(subClassOf ? { subClassOf } : {}) },
})
// KuR-like: Objekt is a kind of CRM's E22 (not taken in), Maßnahme of Objekt and of a class outside every data model, Akteur of none.
const CLASSES = [
  cls("obj", "Objekt", [{ uri: `${CRM}E22_Human-Made_Object` }]),
  cls("act", "Maßnahme", [{ ref: "obj" }, { uri: OTHER }]),
  cls("akt", "Akteur"),
]
const TREE = [
  { local_id: "obj", label: "Objekt", parent: null, status: "active" },
  { local_id: "act", label: "Maßnahme", parent: "obj", status: "active" },
  { local_id: "akt", label: "Akteur", parent: null, status: "active" },
]
const SNAPSHOT = {
  project: { namespace: CRM },
  resources: [
    { local_id: "E22_Human-Made_Object", type: "owl:Class", data: { label: { en: "E22 Human-Made Object" } } },
  ],
}

beforeAll(() => {
  const svg = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect }
  svg.getBBox ??= () => ({ x: 0, y: 0, width: 40, height: 12 }) as DOMRect
})

beforeEach(() => {
  vi.mocked(resourceTree).mockResolvedValue({ data: TREE } as never)
  vi.mocked(listResources).mockImplementation(async ({ query }) => {
    const items = query?.type === "owl:Class" ? CLASSES : []
    return { data: { count: items.length, items } } as never
  })
  vi.mocked(registryProperties).mockResolvedValue({ data: [] } as never)
  vi.mocked(getRelease).mockResolvedValue({ data: SNAPSHOT } as never)
  vi.mocked(getProject).mockResolvedValue({ data: projectFixture({ slug: "crm", effective_namespace: CRM }) } as never)
  vi.mocked(getResource).mockImplementation(
    async ({ query }) => ({ data: CLASSES.find((c) => c.local_id === query.local_id) }) as never
  )
})

const hidden = { hidden: true }
const table = () => screen.findByRole("table", { name: "Classes", ...hidden })
/** The body rows; a row is found by the class it lists (its first cell), not by a parent it names. */
const rows = async () =>
  within(await table())
    .getAllByRole("row", hidden)
    .slice(1)
const rowOf = async (label: string) =>
  (await rows()).find((row) => row.querySelector("td button")?.textContent === label)!
const names = async () => (await rows()).map((row) => row.querySelector("td button")?.textContent)
const columnMenu = async (label: string) =>
  userEvent.click(within(await table()).getByRole("button", { name: `Column options: ${label}`, ...hidden }))

afterEach(() => window.localStorage.clear())

describe("the class table (WP-129)", () => {
  it("names every parent in plain words: own ones, built-on ones without their code, others as outside", async () => {
    storeModelView("kur", "table")
    renderWithProviders(<ClassBrowser project={project} />)
    await waitFor(async () => expect(within(await rowOf("Objekt")).getByText("Human-Made Object")).toBeInTheDocument())
    const action = await rowOf("Maßnahme")
    expect(within(action).getByRole("button", { name: "Objekt", ...hidden })).toBeInTheDocument()
    expect(within(action).getByText("Thing")).toBeInTheDocument()
    expect(within(action).getByText("outside this data model")).toBeInTheDocument()
    expect(within(await rowOf("Akteur")).getByText("—")).toBeInTheDocument()
    expect((await table()).textContent).not.toMatch(TECHNICAL)
  })

  it("searches by name and by parent, sorts by any column and shows only classes without a parent", async () => {
    storeModelView("kur", "table")
    renderWithProviders(<ClassBrowser project={project} />)
    await waitFor(async () => expect(within(await rowOf("Objekt")).getByText("Human-Made Object")).toBeInTheDocument())
    fireEvent.change(screen.getByRole("searchbox", { name: "Search classes…" }), { target: { value: "human" } })
    expect(await names()).toEqual(["Objekt"])
    fireEvent.change(screen.getByRole("searchbox", { name: "Search classes…" }), { target: { value: "" } })

    await columnMenu("Label")
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sort Z–A" }))
    expect(await names()).toEqual(["Objekt", "Maßnahme", "Akteur"])
    await columnMenu("is a kind of")
    await userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Show only empty" }))
    expect(await names()).toEqual(["Akteur"])
  })

  it("one selection with the graph across a switch: a clicked node is the marked row, a row selects and focuses its class", async () => {
    const { router } = renderWithProviders(<ClassBrowser project={project} />)
    const graph = await findClassGraph()
    fireEvent.click(await within(graph).findByRole("button", { name: "Objekt", ...hidden }))
    expect(router.state.location.search).toBe("?item=obj")
    switchModelView("Table")
    await waitFor(async () => expect(await rowOf("Objekt")).toHaveAttribute("aria-selected", "true"))

    fireEvent.click(within(await rowOf("Maßnahme")).getByRole("button", { name: "Maßnahme", ...hidden }))
    expect(router.state.location.search).toBe("?item=act")
    switchModelView("Graph")
    await findClassGraph()
    const trail = await screen.findByRole("navigation", { name: "Earlier focuses", ...hidden })
    expect(within(trail).getByText("Maßnahme")).toHaveAttribute("aria-current", "page")
    switchModelView("Table")
    expect(await rowOf("Maßnahme")).toHaveAttribute("aria-selected", "true")
    expect(await rowOf("Objekt")).toHaveAttribute("aria-selected", "false")
  })

  it("shows the graph or the table, one at a time; the choice is remembered for the data model, the graph first (WP-226)", async () => {
    const first = renderWithProviders(<ClassBrowser project={project} />)
    await findClassGraph()
    expect(screen.queryByRole("table", { name: "Classes", ...hidden })).toBeNull()
    expect(screen.getByRole("button", { name: "Graph", ...hidden })).toHaveAttribute("aria-pressed", "true")
    switchModelView("Table")
    expect(await table()).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Graph of classes", ...hidden })).toBeNull()
    first.unmount()

    renderWithProviders(<ClassBrowser project={project} />)
    expect(await table()).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Table", ...hidden })).toHaveAttribute("aria-pressed", "true")
    expect(window.localStorage.getItem("conserfairy:view:model:kur")).toBe("table")
  })
})

describe("Data model downloads (WP-179)", () => {
  const formats = [
    ["as linked data (Turtle)", "ttl"],
    ["as linked data (JSON-LD)", "jsonld"],
    ["as linked data (RDF/XML)", "xml"],
  ]

  it("the classes page downloads the data model as it is now, in every format", async () => {
    renderWithProviders(<ClassBrowser project={project} />)
    await userEvent.click(await screen.findByRole("button", { name: "Download all" }))
    for (const [name, format] of formats)
      expect(screen.getByRole("menuitem", { name })).toHaveAttribute("href", `/api/projects/kur/rdf?format=${format}`)
    expect(screen.queryByRole("menuitem", { name: "as a table (CSV)" })).toBeNull()
  })

  it("each version downloads the data model exactly as published, next to JSON", async () => {
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "0.4", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    renderWithProviders(<ReleaseList slug="kur" kind="ontology" />)
    await userEvent.click(await screen.findByRole("button", { name: "Download" }))
    for (const [name, format] of formats)
      expect(screen.getByRole("menuitem", { name })).toHaveAttribute(
        "href",
        `/api/projects/kur/releases/0.4/rdf?format=${format}`
      )
    expect(screen.getByRole("menuitem", { name: "as JSON" })).toHaveAttribute("href", "/api/projects/kur/releases/0.4")
  })
})
