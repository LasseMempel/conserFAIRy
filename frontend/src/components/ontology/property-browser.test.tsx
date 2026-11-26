import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { getProject, getRelease, listResources, registryProperties, resourceTree } from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { PropertyBrowser } from "@/components/ontology/property-browser"
import { projectFixture } from "@/test/fixtures"
import { findClassGraph, storeModelView, switchModelView } from "@/test/graph"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

// Most cases are about the table; the graph is the default view (WP-226 D2).
beforeEach(() => ["kur", "onto"].forEach((slug) => storeModelView(slug, "table")))
afterEach(() => window.localStorage.clear())

describe("PropertyBrowser", () => {
  it("lists both property kinds with what they apply to and their value in plain words (WP-124)", async () => {
    vi.mocked(listResources).mockImplementation(async (options) => {
      const object = options.query?.type === "owl:ObjectProperty"
      const item = object
        ? {
            local_id: "dok",
            type: "owl:ObjectProperty",
            data: {
              label: { en: "documents" },
              domain: [{ ref: "K1" }],
              range: [{ uri: "http://www.cidoc-crm.org/cidoc-crm/E22" }],
            },
          }
        : {
            local_id: "ziel",
            type: "owl:DatatypeProperty",
            data: {
              label: { en: "objective" },
              domain: [{ ref: "K1" }],
              range: [{ uri: "http://www.w3.org/2000/01/rdf-schema#Literal" }],
            },
          }
      return {
        data: {
          count: 1,
          items: [{ ...item, uri: null, status: "active", replaced_by: null, created_at: "", updated_at: "" }],
        },
      } as never
    })
    vi.mocked(resourceTree).mockImplementation(
      async (options) =>
        ({
          data:
            options.query?.type === "owl:Class"
              ? [{ local_id: "K1", label: "Erhaltungskonzept", parent: null, status: "active" }]
              : [],
        }) as never
    )
    renderWithProviders(<PropertyBrowser project={projectFixture()} />)
    expect(await screen.findByText("documents")).toBeInTheDocument()
    expect(screen.queryByText("Object property")).toBeNull()
    expect(screen.getByText("something else")).toBeInTheDocument()
    const table = screen.getByRole("table", { name: "Properties", hidden: true })
    expect(await within(table).findAllByRole("button", { name: "Erhaltungskonzept", hidden: true })).toHaveLength(2)
    expect(screen.getByRole("link", { name: "E22" })).toHaveAttribute("href", "http://www.cidoc-crm.org/cidoc-crm/E22")
    expect(screen.queryByRole("link", { name: "Literal" })).toBeNull()
  })

  describe("every property, never cut off (WP-116)", () => {
    const property = (type: string, i: number) => ({
      local_id: `${type}-${i}`,
      uri: null,
      type,
      status: "active",
      replaced_by: null,
      created_at: "",
      updated_at: "",
      data: { label: { en: `${type === "owl:ObjectProperty" ? "relation" : "value"} ${i}` } },
    })
    const serve = (objects: number, datatypes: number) =>
      vi.mocked(listResources).mockImplementation(async (options) => {
        const type = options.query?.type ?? ""
        const total = type === "owl:ObjectProperty" ? objects : datatypes
        const offset = options.query?.offset ?? 0
        const end = Math.min(total, offset + (options.query?.limit ?? 100))
        return {
          data: {
            count: total,
            items: Array.from({ length: Math.max(0, end - offset) }, (_, k) => property(type, offset + k)),
          },
        } as never
      })

    it("loads the next page when there are 501 object properties and shows the total", async () => {
      vi.mocked(listResources).mockReset()
      vi.mocked(resourceTree).mockResolvedValue({ data: [] } as never)
      serve(501, 2)
      renderWithProviders(<PropertyBrowser project={projectFixture()} />)
      expect(await screen.findByText("relation 500")).toBeInTheDocument()
      expect(screen.getByText("relation 0")).toBeInTheDocument()
      expect(screen.getByText("503 properties")).toBeInTheDocument()
      const offsets = vi
        .mocked(listResources)
        .mock.calls.filter(([o]) => o.query?.type === "owl:ObjectProperty")
        .map(([o]) => o.query?.offset)
      expect(offsets).toEqual([0, 500])
    })

    it("asks once per kind below the page cap", async () => {
      vi.mocked(listResources).mockReset()
      vi.mocked(resourceTree).mockResolvedValue({ data: [] } as never)
      serve(3, 1)
      renderWithProviders(<PropertyBrowser project={projectFixture()} />)
      expect(await screen.findByText("4 properties")).toBeInTheDocument()
      const properties = vi.mocked(listResources).mock.calls.filter(([o]) => o.query?.type !== "owl:Class")
      expect(properties.map(([o]) => o.query?.limit)).toEqual([500, 500])
    })
  })

  it("shows properties no longer in use only when the switch is on (WP-128 D2)", async () => {
    const row = (local_id: string, status: string) => ({
      local_id,
      uri: null,
      type: "owl:DatatypeProperty",
      status,
      replaced_by: null,
      created_at: "",
      updated_at: "",
      data: { label: { en: local_id } },
    })
    vi.mocked(listResources).mockReset()
    vi.mocked(resourceTree).mockResolvedValue({ data: [] } as never)
    vi.mocked(listResources).mockImplementation(async (options) => {
      const items =
        options.query?.type === "owl:DatatypeProperty" ? [row("width", "active"), row("girth", "deprecated")] : []
      return { data: { count: items.length, items } } as never
    })
    renderWithProviders(<PropertyBrowser project={projectFixture({ slug: "onto" })} />)
    expect(await screen.findByText("width")).toBeInTheDocument()
    expect(screen.queryByText("girth")).toBeNull()
    fireEvent.click(screen.getByRole("checkbox", { name: "Show entries no longer in use" }))
    expect(await screen.findByText("girth")).toBeInTheDocument()
    expect(window.localStorage.getItem("conserfairy:view:deprecated:onto")).toBe("show")
  })
})

describe("what a property is based on (WP-129)", () => {
  const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
  const relation = (local_id: string, label: string, subPropertyOf: unknown[]): ResourceOut => ({
    local_id,
    type: "owl:ObjectProperty",
    uri: null,
    status: "active",
    replaced_by: null,
    created_at: "",
    updated_at: "",
    data: { label: { en: label }, domain: [{ ref: "K1" }], range: [{ ref: "K2" }], subPropertyOf },
  })
  // A KuR relation property (WP-182) based on a CRM property, and an own one based on it.
  const OBJECTS = [
    relation("treated", "treated object", [{ uri: `${CRM}P16_used_specific_object` }]),
    relation("cleaned", "cleaned object", [{ ref: "treated" }]),
  ]
  const SNAPSHOT = {
    project: { namespace: CRM },
    resources: [
      {
        local_id: "P16_used_specific_object",
        type: "owl:ObjectProperty",
        data: { label: { en: "P16 used specific object (was used for)" } },
      },
    ],
  }
  const IMPORT = { project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" } }
  const project = { ...projectFixture({ slug: "kur", origin: "reused", role: "editor" }), imports: [IMPORT] }

  beforeAll(() => {
    const svg = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect }
    svg.getBBox ??= () => ({ x: 0, y: 0, width: 40, height: 12 }) as DOMRect
  })

  const serve = () => {
    vi.mocked(listResources).mockReset()
    vi.mocked(listResources).mockImplementation(async ({ query }) => {
      const items = query?.type === "owl:ObjectProperty" ? OBJECTS : []
      return { data: { count: items.length, items } } as never
    })
    vi.mocked(resourceTree).mockImplementation(async ({ query }) => {
      const rows =
        query?.type === "owl:Class"
          ? [
              { local_id: "K1", label: "Maßnahme", parent: null, status: "active" },
              { local_id: "K2", label: "Objekt", parent: null, status: "active" },
            ]
          : query?.type === "owl:ObjectProperty"
            ? OBJECTS.map((p) => ({
                local_id: p.local_id,
                label: (p.data.label as { en: string }).en,
                parent: null,
                status: "active",
              }))
            : []
      return { data: rows } as never
    })
    vi.mocked(registryProperties).mockResolvedValue({ data: [] } as never)
    vi.mocked(getRelease).mockResolvedValue({ data: SNAPSHOT } as never)
    vi.mocked(getProject).mockResolvedValue({
      data: projectFixture({ slug: "crm", effective_namespace: CRM }),
    } as never)
  }
  const rowOf = (label: string) =>
    within(screen.getByRole("table", { name: "Properties", hidden: true }))
      .getAllByRole("row", { hidden: true })
      .find((row) => row.querySelector("td button")?.textContent === label)!

  it("names each property's superproperty by label, from CRM without its code or address, own ones as a link", async () => {
    serve()
    renderWithProviders(<PropertyBrowser project={project} />)
    expect(await screen.findByText("cleaned object")).toBeInTheDocument()
    await waitFor(() =>
      expect(within(rowOf("treated object")).getByText("used specific object (was used for)")).toBeInTheDocument()
    )
    expect(
      within(rowOf("cleaned object")).getByRole("button", { name: "treated object", hidden: true })
    ).toBeInTheDocument()
    expect(rowOf("treated object").textContent).not.toMatch(/https?:|P16|crm:/)
  })

  it("the edge's tooltip names what the relation is based on and what is based on it; the selected one stands out", async () => {
    serve()
    storeModelView("kur", "graph")
    renderWithProviders(<PropertyBrowser project={project} />, { route: "/?item=treated" })
    const graph = await findClassGraph()
    expect(
      await within(graph).findByText("Based on: used specific object (was used for) · More specific: cleaned object")
    ).toBeInTheDocument()
    const width = (id: string) =>
      document.querySelector<SVGElement>(`.react-flow__edge[data-id="${id}"] path`)?.style.strokeWidth
    await waitFor(() => expect(width("relation:treated:K1>K2")).toBe("3"))
    expect(width("relation:cleaned:K1>K2")).toBe("1.5")
  })

  it("shows table or graph, one at a time; a property picked in the table stands out once the graph is shown (WP-226)", async () => {
    serve()
    const { router } = renderWithProviders(<PropertyBrowser project={project} />)
    expect(await screen.findByText("cleaned object")).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Graph of classes", hidden: true })).toBeNull()
    fireEvent.click(within(rowOf("treated object")).getByRole("button", { name: "treated object", hidden: true }))
    expect(router.state.location.search).toBe("?item=treated")
    switchModelView("Graph")
    await findClassGraph()
    expect(screen.queryByRole("table", { name: "Properties", hidden: true })).toBeNull()
    const width = (id: string) =>
      document.querySelector<SVGElement>(`.react-flow__edge[data-id="${id}"] path`)?.style.strokeWidth
    await waitFor(() => expect(width("relation:treated:K1>K2")).toBe("3"))
    expect(window.localStorage.getItem("conserfairy:view:model:kur")).toBe("graph")
  })
})
