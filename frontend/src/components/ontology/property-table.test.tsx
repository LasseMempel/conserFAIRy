import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { listResources, resourceTree } from "@/api/app/sdk.gen"
import { PropertyTable } from "@/components/ontology/property-table"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ listResources: vi.fn(), resourceTree: vi.fn(), getResource: vi.fn(), registryProperties: vi.fn() }))

describe("PropertyTable", () => {
  it("lists both property kinds with domain and range", async () => {
    vi.mocked(listResources).mockImplementation(async (options) => {
      const object = options.query?.type === "owl:ObjectProperty"
      const item = object
        ? { local_id: "dok", type: "owl:ObjectProperty", data: { label: { en: "documents" }, domain: { ref: "K1" }, range: { uri: "http://www.cidoc-crm.org/cidoc-crm/E22" } } }
        : { local_id: "ziel", type: "owl:DatatypeProperty", data: { label: { en: "objective" }, domain: { ref: "K1" }, range: { uri: "http://www.w3.org/2000/01/rdf-schema#Literal" } } }
      return { data: { count: 1, items: [{ ...item, uri: null, status: "active", replaced_by: null, created_at: "", updated_at: "" }] } } as never
    })
    vi.mocked(resourceTree).mockImplementation(async (options) =>
      ({ data: options.query?.type === "owl:Class" ? [{ local_id: "K1", label: "Erhaltungskonzept", parent: null, status: "active" }] : [] }) as never)
    renderWithProviders(<PropertyTable project={projectFixture()} />)
    expect(await screen.findByText("documents")).toBeInTheDocument()
    expect(screen.getByText("Object property")).toBeInTheDocument()
    expect(screen.getByText("Datatype property")).toBeInTheDocument()
    expect(await screen.findAllByRole("button", { name: "Erhaltungskonzept" })).toHaveLength(2)
    expect(screen.getByRole("link", { name: "E22" })).toHaveAttribute("href", "http://www.cidoc-crm.org/cidoc-crm/E22")
    expect(screen.getByRole("link", { name: "Literal" })).toBeInTheDocument()
  })
})
