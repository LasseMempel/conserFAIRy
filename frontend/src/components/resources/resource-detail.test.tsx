import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { entryRdf, getResource, listResources, registryProperties, resourceConnections } from "@/api/app/sdk.gen"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { buildTree } from "@/lib/tree"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const TREE = buildTree([
  { local_id: "R", label: "Werkstoffe", parent: null, status: "active" },
  { local_id: "M", label: "Metall", parent: "R", status: "active" },
  { local_id: "E", label: "Eisen", parent: "M", status: "active" },
])
const PROPERTIES = [
  {
    name: "prefLabel",
    iri: "skos:prefLabel",
    group: "skos",
    kind: "literal",
    lang: true,
    multi: false,
    visible: true,
    derived: false,
    csv_header: "prefLabel",
  },
  {
    name: "broader",
    iri: "skos:broader",
    group: "skos",
    kind: "ref",
    lang: false,
    multi: false,
    visible: true,
    derived: false,
    csv_header: "broader",
  },
  {
    name: "exactMatch",
    iri: "skos:exactMatch",
    group: "skos",
    kind: "ref",
    lang: false,
    multi: true,
    visible: true,
    derived: false,
    csv_header: "exactMatch",
  },
]

beforeEach(() => {
  vi.mocked(resourceConnections).mockResolvedValue({ data: { groups: [] } } as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: 0, items: [] } } as never)
  vi.mocked(registryProperties).mockResolvedValue({ data: PROPERTIES } as never)
  vi.mocked(getResource).mockResolvedValue({
    data: {
      local_id: "M",
      uri: "https://example.org/voc/M",
      type: "skos:Concept",
      status: "deprecated",
      replaced_by: { uri: "https://example.org/other" },
      data: {
        prefLabel: { de: "Metall", en: "Metal" },
        broader: { ref: "R" },
        exactMatch: [{ uri: "https://vocab.getty.edu/aat/300010900" }, { uri: "javascript:alert(1)" }],
        legacyNote: "kept",
      },
      created_at: "",
      updated_at: "",
    },
  } as never)
})

describe("ResourceDetail", () => {
  it("lists what other projects link to the term under Connections (WP-162)", async () => {
    const entries = [{ project_title: { en: "Doc A" }, slug: "a", local_id: "object/1", label: "Jug", kind: "record" }]
    const group = {
      property: "https://example.org/onto/material",
      inverse: false,
      name: null,
      label: { en: "material" },
    }
    vi.mocked(resourceConnections).mockResolvedValue({ data: { groups: [{ ...group, total: 1, entries }] } } as never)
    renderWithProviders(
      <ResourceDetail project={projectFixture({ kind: "vocabulary" })} tree={TREE} localId="M" onSelect={vi.fn()} />
    )
    const used = await screen.findByRole("group", { name: "Used in 1 record" })
    expect(within(used).getByRole("link", { name: "Jug" })).toHaveAttribute("href", "/p/a/records/object/1")
    expect(vi.mocked(resourceConnections).mock.calls[0][0]).toMatchObject({ query: { local_id: "M" } })
  })

  it("shows values, refs, links, unknown keys, path and children", async () => {
    const onSelect = vi.fn()
    renderWithProviders(
      <ResourceDetail project={projectFixture({ kind: "vocabulary" })} tree={TREE} localId="M" onSelect={onSelect} />
    )
    expect(await screen.findByText("Metal")).toBeInTheDocument()
    expect(screen.getByText("https://example.org/voc/M")).toBeInTheDocument()
    expect(screen.getByText("no longer in use")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /example\.org\/other/ })).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: /getty/ })).toHaveAttribute("rel", "noopener noreferrer")
    expect(screen.getByText("javascript:alert(1)").closest("a")).toBeNull()
    expect(await screen.findByText("legacyNote")).toBeInTheDocument()
    expect(screen.getByText("Children (1)")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Eisen" }))
    expect(onSelect).toHaveBeenCalledWith("E")
    fireEvent.click(screen.getAllByRole("button", { name: "Werkstoffe" })[0])
    expect(onSelect).toHaveBeenCalledWith("R")
  })

  it("shows the term's own RDF only inside the technical details (WP-212)", async () => {
    vi.mocked(entryRdf).mockResolvedValue({ data: "<https://example.org/voc/M> a skos:Concept ." } as never)
    renderWithProviders(
      <ResourceDetail project={projectFixture({ kind: "vocabulary" })} tree={TREE} localId="M" onSelect={vi.fn()} />
    )
    const open = await screen.findByRole("button", { name: "Technical details" })
    expect(screen.queryByRole("region", { name: "The entry as linked data" })).toBeNull()
    expect(entryRdf).not.toHaveBeenCalled()
    fireEvent.click(open)
    const rdf = await screen.findByRole("region", { name: "The entry as linked data" })
    expect(await within(rdf).findByText("<https://example.org/voc/M> a skos:Concept .")).toBeInTheDocument()
    expect(vi.mocked(entryRdf).mock.calls[0][0]).toMatchObject({ query: { id: "M", format: "ttl" }, parseAs: "text" })
    expect(within(rdf).getByRole("link", { name: "Download as linked data (JSON-LD)" })).toHaveAttribute(
      "href",
      "/api/projects/kur/resources/item/rdf?id=M&format=jsonld"
    )
  })

  it("marks foreign elements of reused ontologies", async () => {
    vi.mocked(getResource).mockResolvedValue({
      data: {
        local_id: "http://www.cidoc-crm.org/cidoc-crm/E22",
        uri: "http://www.cidoc-crm.org/cidoc-crm/E22",
        type: "owl:Class",
        status: "active",
        replaced_by: null,
        data: { label: { en: "Human-Made Object" } },
        created_at: "",
        updated_at: "",
      },
    } as never)
    renderWithProviders(
      <ResourceDetail
        project={projectFixture({ origin: "reused" })}
        localId="http://www.cidoc-crm.org/cidoc-crm/E22"
        onSelect={vi.fn()}
      />
    )
    expect(await screen.findByText("imported (read-only)")).toBeInTheDocument()
  })

  it("shows the classes a property applies to in plain words (WP-132)", async () => {
    const ref = (name: string) => ({
      ...PROPERTIES[1],
      name,
      iri: `rdfs:${name}`,
      group: "rdfs",
      multi: true,
      csv_header: name,
    })
    vi.mocked(registryProperties).mockResolvedValue({ data: [ref("domain"), ref("range")] } as never)
    vi.mocked(getResource).mockResolvedValue({
      data: {
        local_id: "P",
        uri: null,
        type: "owl:ObjectProperty",
        status: "active",
        replaced_by: null,
        data: { domain: [{ ref: "O" }, { ref: "S" }], range: [{ ref: "O" }] },
        created_at: "",
        updated_at: "",
      },
    } as never)
    const tree = buildTree([
      { local_id: "O", label: "Object", parent: null, status: "active" },
      { local_id: "S", label: "Sample", parent: null, status: "active" },
    ])
    renderWithProviders(<ResourceDetail project={projectFixture()} tree={tree} localId="P" onSelect={vi.fn()} />)
    const term = await screen.findByText("Applies to")
    const value = term.nextElementSibling as HTMLElement
    expect(
      within(value)
        .getAllByRole("button")
        .map((b) => b.textContent)
    ).toEqual(["Object", "Sample"])
    expect(screen.getByText(/^Value/)).toBeInTheDocument()
  })

  it("is closed without a selection", () => {
    renderWithProviders(<ResourceDetail project={projectFixture()} localId={null} onSelect={vi.fn()} />)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(getResource).not.toHaveBeenCalled()
  })
})
