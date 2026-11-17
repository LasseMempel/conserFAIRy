import { fireEvent, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { listResources, resourceTree } from "@/api/app/sdk.gen"
import { PropertyTable } from "@/components/ontology/property-table"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

describe("PropertyTable", () => {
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
    renderWithProviders(<PropertyTable project={projectFixture()} />)
    expect(await screen.findByText("documents")).toBeInTheDocument()
    expect(screen.queryByText("Object property")).toBeNull()
    expect(screen.getByText("something else")).toBeInTheDocument()
    expect(await screen.findAllByRole("button", { name: "Erhaltungskonzept" })).toHaveLength(2)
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
      renderWithProviders(<PropertyTable project={projectFixture()} />)
      expect(await screen.findByText("relation 500")).toBeInTheDocument()
      expect(screen.getByText("relation 0")).toBeInTheDocument()
      expect(screen.getByRole("status")).toHaveTextContent("503 properties")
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
      renderWithProviders(<PropertyTable project={projectFixture()} />)
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("4 properties"))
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
    renderWithProviders(<PropertyTable project={projectFixture({ slug: "onto" })} />)
    expect(await screen.findByText("width")).toBeInTheDocument()
    expect(screen.queryByText("girth")).toBeNull()
    fireEvent.click(screen.getByRole("checkbox", { name: "Show entries no longer in use" }))
    expect(await screen.findByText("girth")).toBeInTheDocument()
    expect(window.localStorage.getItem("conserfairy:view:deprecated:onto")).toBe("show")
    window.localStorage.clear()
  })
})
