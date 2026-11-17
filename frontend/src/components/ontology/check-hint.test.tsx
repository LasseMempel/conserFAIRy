import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getResource, listResources, ontologyChecks, resourceConnections, resourceTree } from "@/api/app/sdk.gen"
import type { OntologyChecksOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { PropertyTable } from "@/components/ontology/property-table"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

// Tier-1 texts (ADR-0023): "CIDOC CRM" in words, never codes, IRIs or class numbers.
const TECHNICAL = /https?:|www\.|crm:|owl:|ontology\.|E\d+_|P\d+_/
const ACTIVE: OntologyChecksOut = {
  active: true,
  items: [
    { local_id: "K1", code: "ontology.no_crm_superclass" },
    { local_id: "K2", code: "ontology.no_crm_superclass" },
    { local_id: "p1", code: "ontology.term_property_unaligned" },
  ],
}
const resource = (localId: string, type: string, label: string) => ({
  local_id: localId,
  uri: null,
  type,
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "",
  data: { label: { en: label } },
})

function serve(checks: OntologyChecksOut) {
  vi.mocked(ontologyChecks).mockResolvedValue({ data: checks } as never)
  vi.mocked(resourceTree).mockImplementation(
    async (options) =>
      ({
        data:
          options.query?.type === "owl:Class"
            ? [
                { local_id: "K1", label: "Treatment", parent: null, status: "active" },
                { local_id: "K2", label: "Sample", parent: null, status: "active" },
                { local_id: "K3", label: "Object", parent: null, status: "active" },
              ]
            : [],
      }) as never
  )
  vi.mocked(listResources).mockImplementation(async (options) => {
    const items =
      options.query?.type === "owl:ObjectProperty"
        ? [resource("p1", "owl:ObjectProperty", "material"), resource("p2", "owl:ObjectProperty", "made by")]
        : []
    return { data: { count: items.length, items } } as never
  })
}

beforeEach(() => {
  vi.mocked(resourceConnections).mockResolvedValue({ data: { groups: [] } } as never)
})

describe("CRM hints (WP-144)", () => {
  it("marks classes in the list and counts the hints in plain words", async () => {
    serve(ACTIVE)
    const { container } = renderWithProviders(<ClassBrowser project={projectFixture()} />)
    expect(await screen.findByText("3 hints about CIDOC CRM")).toBeInTheDocument()
    const tree = screen.getByRole("tree")
    const hinted = within(tree).getAllByLabelText(/Not yet a kind of any CIDOC CRM class/)
    expect(hinted).toHaveLength(2)
    expect(within(tree).getByRole("treeitem", { name: /Object/ })).not.toHaveTextContent("Hint")
    expect(container.textContent).not.toMatch(TECHNICAL)
  })

  it("marks a property in the table", async () => {
    serve(ACTIVE)
    renderWithProviders(<PropertyTable project={projectFixture()} />)
    const row = (await screen.findByText("material")).closest("tr") as HTMLElement
    expect(within(row).getByLabelText(/its values are vocabulary terms/i)).toBeInTheDocument()
    const other = screen.getByText("made by").closest("tr") as HTMLElement
    expect(within(other).queryByText("Hint")).toBeNull()
    expect(screen.getByText("3 hints about CIDOC CRM")).toBeInTheDocument()
  })

  it("shows the full text in the detail panel", async () => {
    serve(ACTIVE)
    vi.mocked(getResource).mockResolvedValue({ data: resource("K1", "owl:Class", "Treatment") } as never)
    renderWithProviders(<ResourceDetail project={projectFixture()} localId="K1" onSelect={() => {}} />)
    const note = await screen.findByRole("note")
    expect(note).toHaveTextContent("Choose what it is a kind of")
    expect(note.textContent).not.toMatch(TECHNICAL)
  })

  it("shows nothing when the ontology does not build on CIDOC CRM", async () => {
    serve({ active: false, items: [] })
    renderWithProviders(<ClassBrowser project={projectFixture()} />)
    expect(await screen.findByRole("treeitem", { name: /Treatment/ })).toBeInTheDocument()
    expect(screen.queryByText(/CIDOC CRM/)).toBeNull()
    expect(screen.queryByText("Hint")).toBeNull()
  })
})
