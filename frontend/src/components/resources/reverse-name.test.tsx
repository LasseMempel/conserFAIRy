import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createResource, getResource, registryProperties } from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { buildTree } from "@/lib/tree"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, patch: Record<string, unknown> = {}) => ({
  name,
  iri: `http://www.w3.org/2002/07/owl#${name}`,
  group: "owl",
  kind: "ref",
  lang: false,
  multi: true,
  visible: true,
  derived: false,
  csv_header: name,
  ...patch,
})
const PROPERTY_PROPS = [
  prop("label", { kind: "literal", lang: true, multi: false }),
  prop("domain"),
  prop("range"),
  prop("inverseOf", { multi: false }),
  prop("equivalentProperty"),
]
const ONTOLOGY = projectFixture({ slug: "sausages", origin: "new", role: "editor" })
const TREE = buildTree([
  { local_id: "made_by", label: "made by", parent: null, status: "active" },
  { local_id: "made", label: "made", parent: null, status: "active" },
  { local_id: "Sausage", label: "Sausage", parent: null, status: "active" },
  { local_id: "Factory", label: "Factory", parent: null, status: "active" },
])
const madeBy = (patch: Partial<ResourceOut> = {}): ResourceOut => ({
  local_id: "made_by",
  uri: null,
  type: "owl:ObjectProperty",
  status: "active",
  replaced_by: null,
  inverse: null,
  data: { label: { en: "made by" }, domain: [{ ref: "Sausage" }], range: [{ ref: "Factory" }] },
  created_at: "",
  updated_at: "2026-11-15T10:00:00Z",
  ...patch,
})
const open = () =>
  renderWithProviders(<ResourceDetail project={ONTOLOGY} tree={TREE} localId="made_by" onSelect={vi.fn()} />)

beforeEach(() => {
  vi.mocked(registryProperties).mockResolvedValue({ data: PROPERTY_PROPS } as never)
  vi.mocked(getResource).mockResolvedValue({ data: madeBy() } as never)
})

describe("reverse name and same as (WP-133)", () => {
  it("shows a reverse name stated on the other property, and same-as entries in plain words", async () => {
    vi.mocked(getResource).mockResolvedValue({
      data: madeBy({
        inverse: { ref: "made" },
        data: {
          ...madeBy().data,
          equivalentProperty: [{ uri: "http://www.cidoc-crm.org/cidoc-crm/P108i_was_produced_by" }],
        },
      }),
    } as never)
    open()
    const term = await screen.findByText("Reverse name:")
    expect(within(term.parentElement!).getByRole("button", { name: "made" })).toBeInTheDocument()
    expect(await screen.findByText("Same as")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /P108i_was_produced_by/ })).toBeInTheDocument()
  })

  it("creates the reverse property with swapped lists in one request; this entry is not written", async () => {
    vi.mocked(createResource).mockResolvedValue({ data: { ...madeBy(), local_id: "made" } } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    const reverse = await screen.findByRole("group", { name: "Or create the reverse property, named" })
    fireEvent.change(within(reverse).getByLabelText("English"), { target: { value: "made" } })
    fireEvent.click(screen.getByRole("button", { name: "Create reverse property" }))
    await waitFor(() => expect(createResource).toHaveBeenCalledTimes(1))
    expect(vi.mocked(createResource).mock.calls[0][0]).toMatchObject({
      path: { slug: "sausages" },
      body: {
        type: "owl:ObjectProperty",
        data: {
          label: { en: "made" },
          domain: [{ ref: "Factory" }],
          range: [{ ref: "Sausage" }],
          inverseOf: { ref: "made_by" },
        },
      },
    })
    expect(await screen.findByText("(stated on that property)")).toBeInTheDocument()
  })

  it("shows a reverse name stated elsewhere read-only in the edit form", async () => {
    vi.mocked(getResource).mockResolvedValue({ data: madeBy({ inverse: { ref: "made" } }) } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    const field = await screen.findByRole("group", { name: "Reverse name" })
    expect(within(field).getByRole("button", { name: "made" })).toBeInTheDocument()
    expect(within(field).queryByRole("button", { name: "Create reverse property" })).toBeNull()
    expect(within(field).getByText(/also change the reverse property/)).toBeInTheDocument()
  })
})

describe("a pair and a plain value (WP-150)", () => {
  it("does not promise a follow for a reverse outside this project", async () => {
    vi.mocked(getResource).mockResolvedValue({
      data: madeBy({
        data: { ...madeBy().data, inverseOf: { uri: "http://www.cidoc-crm.org/cidoc-crm/P108_has_produced" } },
      }),
    } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    const field = await screen.findByRole("group", { name: "Reverse name" })
    expect(within(field).queryByText(/also change the reverse property/)).toBeNull()
  })

  it("warns that a plain value ends the pairing and no longer offers a reverse name", async () => {
    vi.mocked(getResource).mockResolvedValue({ data: madeBy({ inverse: { ref: "made" } }) } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    expect(await screen.findByRole("group", { name: "Reverse name" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: /^Text/ }))
    const warning = (await screen.findByText(/Saving ends the pairing with/)).closest("p")!
    expect(within(warning).getByRole("button", { name: "made" })).toBeInTheDocument()
    expect(screen.queryByRole("group", { name: "Reverse name" })).toBeNull()
  })
})
