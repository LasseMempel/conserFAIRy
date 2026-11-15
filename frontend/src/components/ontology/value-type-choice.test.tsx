import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  createResource,
  deprecateResource,
  getRelease,
  getResource,
  listResources,
  registryProperties,
  resourceTree,
  updateResource,
} from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { buildTree } from "@/lib/tree"
import { CRM_TYPE, SKOS_CONCEPT, XSD } from "@/lib/value-types"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, patch: Record<string, unknown> = {}) => ({
  name,
  iri: `rdfs:${name}`,
  group: "rdfs",
  kind: "ref",
  lang: false,
  multi: true,
  visible: true,
  derived: false,
  csv_header: name,
  ...patch,
})
const PROPERTY_PROPS = [prop("label", { kind: "literal", lang: true, multi: false }), prop("domain"), prop("range")]
const CLASS_PROPS = [prop("label", { kind: "literal", lang: true, multi: false }), prop("subClassOf")]
const ROWS = [
  { local_id: "S", label: "Sausage", parent: null, status: "active" },
  { local_id: "F", label: "Factory", parent: null, status: "active" },
  { local_id: "MAT", label: "Material", parent: null, status: "active" },
]
const TREE = buildTree(ROWS)
const entry = (patch: Partial<ResourceOut>): ResourceOut => ({
  local_id: "P1",
  uri: null,
  type: "owl:DatatypeProperty",
  status: "active",
  replaced_by: null,
  data: {},
  created_at: "",
  updated_at: "t1",
  ...patch,
})
const CLASSES = [
  entry({
    local_id: "MAT",
    type: "owl:Class",
    data: { label: { en: "Material" }, subClassOf: [{ uri: SKOS_CONCEPT }] },
  }),
  entry({ local_id: "S", type: "owl:Class", data: { label: { en: "Sausage" } } }),
  entry({ local_id: "F", type: "owl:Class", data: { label: { en: "Factory" } } }),
]
const ONTO = projectFixture({ slug: "onto", origin: "new", status: "draft", role: "editor" })
const ON_CRM = projectFixture({
  slug: "onto",
  origin: "reused",
  status: "draft",
  role: "editor",
  imports: [{ project: "crm", version: "7.1.3", title: { en: "CRM" } }],
} as never)

beforeEach(() => {
  vi.mocked(registryProperties).mockImplementation(
    async ({ path }) => ({ data: path.type === "owl:Class" ? CLASS_PROPS : PROPERTY_PROPS }) as never
  )
  vi.mocked(resourceTree).mockResolvedValue({ data: ROWS } as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: CLASSES.length, items: CLASSES } } as never)
  vi.mocked(createResource).mockImplementation(
    async ({ body }) => ({ data: entry({ local_id: "NEW", type: body.type, data: body.data }) }) as never
  )
  vi.mocked(getRelease).mockResolvedValue({
    data: {
      project: { namespace: "http://www.cidoc-crm.org/cidoc-crm/" },
      resources: [{ local_id: "E55_Type", type: "owl:Class", data: { label: { en: "Type" } } }],
    },
  } as never)
})

const group = (name: string) => screen.getByRole("group", { name })
const writeNew = (values: Record<string, unknown> = {}, project = ONTO) =>
  renderWithProviders(
    <ResourceDetail
      project={project}
      tree={TREE}
      localId={null}
      onSelect={vi.fn()}
      creating={{ type: "owl:ObjectProperty", parent: null, values }}
    />
  )
const name = (text: string) =>
  fireEvent.change(within(group("Name")).getByLabelText("English"), { target: { value: text } })
const pick = async (legend: string, query: string, label: string) => {
  fireEvent.change(within(group(legend)).getByRole("searchbox"), { target: { value: query } })
  fireEvent.click(await within(group(legend)).findByRole("button", { name: new RegExp(`^${label}`) }))
}
const saved = () => vi.mocked(createResource).mock.calls.at(-1)?.[0].body

describe("What is entered here? (WP-124)", () => {
  it('stores "weight" as a decimal number on Sausage: datatype property, domain Sausage, range xsd:decimal', async () => {
    writeNew({ domain: [{ ref: "S" }] })
    fireEvent.click(await screen.findByRole("radio", { name: "Decimal number" }))
    expect(within(group("Applies to")).getByText("Sausage")).toBeInTheDocument()
    name("weight")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved()).toEqual({
        type: "owl:DatatypeProperty",
        data: { label: { en: "weight" }, domain: [{ ref: "S" }], range: [{ uri: XSD + "decimal" }] },
      })
    )
  })

  it.each([
    ["Text", "string"],
    ["Whole number", "integer"],
    ["Date", "date"],
    ["Yes/no", "boolean"],
    ["Web address", "anyURI"],
  ])("stores %s with its XSD range", async (label, datatype) => {
    writeNew()
    fireEvent.click(await screen.findByRole("radio", { name: label }))
    name("x")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(saved()?.data.range).toEqual([{ uri: XSD + datatype }]))
    expect(saved()?.type).toBe("owl:DatatypeProperty")
  })

  it("offers only term classes for a term and stores the class as range", async () => {
    writeNew()
    fireEvent.click(await screen.findByRole("radio", { name: /A term from a vocabulary/ }))
    fireEvent.change(within(group("Which kind of term?")).getByRole("searchbox"), { target: { value: "a" } })
    expect(await within(group("Which kind of term?")).findByRole("button", { name: /^Material/ })).toBeInTheDocument()
    expect(within(group("Which kind of term?")).queryByRole("button", { name: /^Sausage/ })).toBeNull()
    await pick("Which kind of term?", "Mat", "Material")
    name("material")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved()).toEqual({
        type: "owl:ObjectProperty",
        data: { label: { en: "material" }, range: [{ ref: "MAT" }] },
      })
    )
  })

  it("stores any term as skos:Concept, or as E55_Type when the model builds on CIDOC CRM", async () => {
    writeNew()
    fireEvent.click(await screen.findByRole("radio", { name: /A term from a vocabulary/ }))
    expect(screen.getByText("No kind chosen: any term from a vocabulary.")).toBeInTheDocument()
    name("material")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(saved()?.data.range).toEqual([{ uri: SKOS_CONCEPT }]))
  })

  it("uses E55_Type for any term in a model built on CIDOC CRM", async () => {
    writeNew({}, ON_CRM)
    await waitFor(() => expect(getRelease).toHaveBeenCalled())
    fireEvent.click(await screen.findByRole("radio", { name: /A term from a vocabulary/ }))
    name("material")
    await new Promise((resolve) => setTimeout(resolve, 0))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(saved()?.data.range).toEqual([{ uri: CRM_TYPE }]))
  })

  it("creates a kind of term on the spot and picks it", async () => {
    writeNew()
    fireEvent.click(await screen.findByRole("radio", { name: /A term from a vocabulary/ }))
    fireEvent.change(screen.getByLabelText("Name of the new kind of term"), { target: { value: "Farbe" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() =>
      expect(createResource).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { type: "owl:Class", data: { label: { de: "Farbe" }, subClassOf: [{ uri: SKOS_CONCEPT }] } },
        })
      )
    )
    name("colour")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved()).toEqual({
        type: "owl:ObjectProperty",
        data: { label: { en: "colour" }, range: [{ ref: "NEW" }] },
      })
    )
  })

  it('stores "made by" as another thing with the class Factory; without a class it is every kind of thing', async () => {
    writeNew()
    fireEvent.click(await screen.findByRole("radio", { name: /Another thing/ }))
    expect(screen.getByText("No kind chosen: every kind of thing.")).toBeInTheDocument()
    await pick("Which kind of thing?", "Fac", "Factory")
    name("made by")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved()).toEqual({ type: "owl:ObjectProperty", data: { label: { en: "made by" }, range: [{ ref: "F" }] } })
    )
  })

  it("saves every kind of thing without a range", async () => {
    writeNew()
    fireEvent.click(await screen.findByRole("radio", { name: /Another thing/ }))
    name("about")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(saved()).toEqual({ type: "owl:ObjectProperty", data: { label: { en: "about" } } }))
  })

  it("shows no web addresses or technical words in the choice", async () => {
    writeNew()
    for (const choice of [/A term from a vocabulary/, /Another thing/]) {
      fireEvent.click(await screen.findByRole("radio", { name: choice }))
      const text = group("What is entered here?").parentElement?.textContent ?? ""
      expect(text).not.toMatch(/https?:|\b[a-z]+:[A-Z]\w+|owl|xsd|E\d{2}/i)
    }
  })
})

describe("a stored property in plain words (WP-124)", () => {
  it('says "Value: date"; xsd:date only after opening the technical details', async () => {
    vi.mocked(getResource).mockResolvedValue({
      data: entry({ data: { label: { en: "made on" }, range: [{ uri: XSD + "date" }] } }),
    } as never)
    renderWithProviders(<ResourceDetail project={ONTO} tree={TREE} localId="P1" onSelect={vi.fn()} />)
    expect((await screen.findByText(/^Value/)).parentElement).toHaveTextContent("Value: date")
    expect(screen.queryByText(/XMLSchema#date/)).toBeNull()
    expect(screen.queryByText("owl:DatatypeProperty")).toBeNull()
    fireEvent.click(await screen.findByRole("button", { name: "Technical details" }))
    expect(await screen.findByText(XSD + "date")).toBeInTheDocument()
    expect(screen.getByText("owl:DatatypeProperty")).toBeInTheDocument()
  })

  it("reads an imported range outside the offered types back as something else, shown as it is in the form", async () => {
    const literal = "http://www.w3.org/2000/01/rdf-schema#Literal"
    vi.mocked(getResource).mockResolvedValue({
      data: entry({ data: { label: { en: "note" }, range: [{ uri: literal }] } }),
    } as never)
    renderWithProviders(<ResourceDetail project={ONTO} tree={TREE} localId="P1" onSelect={vi.fn()} />)
    expect((await screen.findByText(/^Value/)).parentElement).toHaveTextContent("Value: something else")
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    expect(await screen.findByRole("radio", { name: /Something else/ })).toBeChecked()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it('says "a term from Material" for a term property', async () => {
    vi.mocked(getResource).mockResolvedValue({
      data: entry({ type: "owl:ObjectProperty", data: { label: { en: "material" }, range: [{ ref: "MAT" }] } }),
    } as never)
    renderWithProviders(<ResourceDetail project={ONTO} tree={TREE} localId="P1" onSelect={vi.fn()} />)
    await waitFor(() =>
      expect(screen.getByText(/^Value/).parentElement).toHaveTextContent("Value: a term from Material")
    )
  })
})

describe("changing the value type (D4, WP-146)", () => {
  const text = entry({ data: { label: { en: "maker" }, range: [{ uri: XSD + "string" }] } })
  const openAndChange = async (onSelect = vi.fn()) => {
    vi.mocked(getResource).mockResolvedValue({ data: text } as never)
    renderWithProviders(<ResourceDetail project={ONTO} tree={TREE} localId="P1" onSelect={onSelect} />)
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    expect(await screen.findByRole("radio", { name: "Text" })).toBeChecked()
    fireEvent.click(screen.getByRole("radio", { name: /Another thing/ }))
    await pick("Which kind of thing?", "Fac", "Factory")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
  }

  it("turns a property in no release from text into another thing (type and range change)", async () => {
    vi.mocked(updateResource).mockImplementation(
      async ({ body }) => ({ data: entry({ type: body.type ?? "", data: body.data, updated_at: "t2" }) }) as never
    )
    await openAndChange()
    await waitFor(() =>
      expect(updateResource).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            type: "owl:ObjectProperty",
            data: { label: { en: "maker" }, range: [{ ref: "F" }] },
            updated_at: "t1",
          },
        })
      )
    )
  })

  it("offers to replace a released property by a new one, which then replaces it", async () => {
    vi.mocked(updateResource).mockRejectedValue({ detail: "released", code: "resource.type_released" })
    vi.mocked(deprecateResource).mockResolvedValue({ data: entry({ status: "deprecated" }) } as never)
    const onSelect = vi.fn()
    await openAndChange(onSelect)
    expect(await screen.findByText(/part of a published version/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Replace by a new property" }))
    const replacing = screen.getByRole("region", { name: "Replace by a new property" })
    expect(await within(replacing).findByRole("radio", { name: /Another thing/ })).toBeChecked()
    fireEvent.click(within(replacing).getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved()).toEqual({ type: "owl:ObjectProperty", data: { label: { en: "maker" }, range: [{ ref: "F" }] } })
    )
    await waitFor(() =>
      expect(deprecateResource).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { replaced_by: { ref: "NEW" }, updated_at: "t1" },
        })
      )
    )
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith("NEW"))
  })
})

describe("term classes (ADR-0029 § 4)", () => {
  const plain = entry({
    local_id: "C",
    type: "owl:Class",
    data: { label: { en: "Colour" }, subClassOf: [{ ref: "S" }] },
  })
  const editClass = async (resource: ResourceOut, project = ONTO) => {
    vi.mocked(getResource).mockResolvedValue({ data: resource } as never)
    vi.mocked(updateResource).mockImplementation(
      async ({ body }) => ({ data: { ...resource, data: body.data, updated_at: "t2" } }) as never
    )
    renderWithProviders(
      <ResourceDetail
        project={project}
        tree={TREE}
        localId={resource.local_id}
        onSelect={vi.fn()}
        onNewProperty={vi.fn()}
      />
    )
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    return screen.findByRole("checkbox", { name: "Its entries are terms from a vocabulary" })
  }
  const sent = () => vi.mocked(updateResource).mock.calls.at(-1)?.[0].body.data

  it("ticked without CIDOC CRM adds skos:Concept as superclass", async () => {
    fireEvent.click(await editClass(plain))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(sent()?.subClassOf).toEqual([{ ref: "S" }, { uri: SKOS_CONCEPT }]))
  })

  it("ticked in a model built on CIDOC CRM adds E55_Type", async () => {
    const box = await editClass(plain, ON_CRM)
    await waitFor(() => expect(getRelease).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    fireEvent.click(box)
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(sent()?.subClassOf).toEqual([{ ref: "S" }, { uri: CRM_TYPE }]))
  })

  it("unticking removes the superclass, which the superclass input never shows", async () => {
    const box = await editClass(
      entry({
        local_id: "MAT",
        type: "owl:Class",
        data: { label: { en: "Material" }, subClassOf: [{ uri: SKOS_CONCEPT }] },
      })
    )
    expect(box).toBeChecked()
    expect(within(group("Subclass of")).queryByText(/skos/)).toBeNull()
    fireEvent.click(box)
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(sent()).toEqual({ label: { en: "Material" } }))
  })

  it('says so in the detail and offers "Add property" with the class as "applies to"', async () => {
    vi.mocked(getResource).mockResolvedValue({ data: CLASSES[0] } as never)
    const onNewProperty = vi.fn()
    renderWithProviders(
      <ResourceDetail project={ONTO} tree={TREE} localId="MAT" onSelect={vi.fn()} onNewProperty={onNewProperty} />
    )
    await waitFor(() =>
      expect(screen.getByText(/^Entries/).parentElement).toHaveTextContent("Entries: terms from a vocabulary")
    )
    fireEvent.click(screen.getByRole("button", { name: "Add property" }))
    expect(onNewProperty).toHaveBeenCalledWith({ domain: [{ ref: "MAT" }] })
  })
})
