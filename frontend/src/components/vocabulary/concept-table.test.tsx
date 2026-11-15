import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { listResources, registryProperties } from "@/api/app/sdk.gen"
import type { PropertyOut } from "@/api/app/types.gen"
import { ConceptTable } from "@/components/vocabulary/concept-table"
import { invalidateResources } from "@/hooks/use-resources"
import { buildTree } from "@/lib/tree"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, extra: Partial<PropertyOut> = {}): PropertyOut => ({
  name,
  iri: `skos:${name}`,
  group: "skos",
  kind: "literal",
  lang: false,
  multi: false,
  visible: false,
  derived: false,
  csv_header: name,
  ...extra,
})
const PROPERTIES = [
  prop("prefLabel", { lang: true, visible: true }),
  prop("notation", { visible: true }),
  prop("altLabel", { lang: true, multi: true }),
  prop("definition", { lang: true, visible: true }),
  prop("broader", { kind: "ref", visible: true }),
  prop("narrower", { kind: "ref", multi: true, derived: true }),
  prop("creator", { group: "dcterms", multi: true }),
  // A property new in the registry: no plain label, no group label yet.
  prop("depiction", { group: "foaf", kind: "uri" }),
]
const TREE = buildTree([
  { local_id: "M", label: "Material", parent: null, status: "active" },
  { local_id: "H", label: "Holz", parent: "M", status: "active" },
])
const HOLZ = {
  local_id: "H",
  uri: "https://example.org/H",
  type: "skos:Concept",
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "",
  data: {
    prefLabel: { de: "Holz", en: "Wood" },
    altLabel: { de: ["Nutzholz", "Bauholz"] },
    definition: { de: "Faserstoff", en: "Fibrous" },
    broader: { ref: "M" },
  },
}
const query = () => vi.mocked(listResources).mock.lastCall?.[0].query

function renderTable() {
  return renderWithProviders(
    <ConceptTable slug="thes" lang="de" languages={["de", "en"]} tree={TREE} onSelect={vi.fn()} />
  )
}
const openMenu = async (label: string) =>
  fireEvent.pointerDown(await screen.findByRole("button", { name: `Column options: ${label}` }), {
    button: 0,
    ctrlKey: false,
    pointerType: "mouse",
  })
const columns = () => screen.getAllByRole("columnheader").map((header) => header.textContent)

beforeEach(() => {
  vi.mocked(registryProperties).mockResolvedValue({ data: PROPERTIES } as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: 1, items: [HOLZ] } } as never)
})

afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe("ConceptTable", () => {
  it("shows the registry defaults and the term with its code", async () => {
    renderTable()
    expect(await screen.findByText("Faserstoff")).toBeInTheDocument()
    expect(columns()).toEqual(["Term", "Definition", "Broader term", "Status"])
    expect(screen.getByRole("button", { name: "Material" })).toBeInTheDocument()
    expect(screen.getByText("H")).toBeInTheDocument()
  })

  it("adds a column from the picker and sorts by it", async () => {
    renderTable()
    fireEvent.click(await screen.findByRole("button", { name: "Columns" }))
    const picker = await screen.findByRole("dialog")
    expect(within(picker).getByRole("group", { name: "Terms, notes and relations" })).toBeInTheDocument()
    fireEvent.click(within(picker).getByRole("checkbox", { name: "Other names" }))
    expect(await screen.findByText("Nutzholz; Bauholz")).toBeInTheDocument()
    await openMenu("Other names")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sort A–Z" }))
    await waitFor(() => expect(query()).toMatchObject({ sort: "altLabel", lang: "de" }))
    await openMenu("Other names")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sort Z–A" }))
    await waitFor(() => expect(query()).toMatchObject({ sort: "-altLabel" }))
  })

  it("offers a property new in the registry under its own group, and searches columns", async () => {
    renderTable()
    fireEvent.click(await screen.findByRole("button", { name: "Columns" }))
    const picker = await screen.findByRole("dialog")
    expect(
      within(await within(picker).findByRole("group", { name: "foaf" })).getByRole("checkbox", { name: "depiction" })
    ).toBeInTheDocument()
    fireEvent.change(within(picker).getByRole("searchbox", { name: "Find a column…" }), { target: { value: "creat" } })
    expect(
      within(picker)
        .getAllByRole("checkbox")
        .map((box) => box.getAttribute("aria-label") ?? box.parentElement?.textContent)
    ).toEqual(["Created by"])
  })

  it("filters to entries without a definition", async () => {
    renderTable()
    await openMenu("Definition")
    vi.mocked(listResources).mockResolvedValue({
      data: { count: 1, items: [{ ...HOLZ, data: { prefLabel: { de: "Leer" } } }] },
    } as never)
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Show only empty" }))
    expect(await screen.findByText("Leer")).toBeInTheDocument()
    expect(query()).toMatchObject({ missing: "definition", offset: 0 })
  })

  it("offers only what the API supports for derived columns", async () => {
    window.localStorage.setItem("conserfairy:table:thes", JSON.stringify({ v: 1, columns: ["narrower"] }))
    renderTable()
    await openMenu("Narrower terms")
    expect(await screen.findByRole("menuitem", { name: "Hide column" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Sort A–Z" })).toBeNull()
    expect(screen.queryByRole("menuitemcheckbox", { name: "Show only empty" })).toBeNull()
  })

  it("compares every language text with a second language", async () => {
    renderTable()
    fireEvent.pointerDown(await screen.findByRole("combobox", { name: "Compare with a second language" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: "Compare with en" }))
    expect(await screen.findByText("Fibrous")).toBeInTheDocument()
    expect(columns()).toEqual([
      "Term (de)",
      "Term (en)",
      "Definition (de)",
      "Definition (en)",
      "Broader term",
      "Status",
    ])
    expect(screen.getByText("Wood")).toBeInTheDocument()
  })

  it("filters by status and by branch", async () => {
    renderTable()
    fireEvent.pointerDown(await screen.findByRole("combobox", { name: "Status" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: "in use" }))
    await waitFor(() => expect(query()).toMatchObject({ status: "active" }))
    fireEvent.click(screen.getByRole("button", { name: "Show only the terms below one term" }))
    const popover = await screen.findByRole("dialog")
    fireEvent.change(within(popover).getByRole("searchbox", { name: "Search for a term…" }), {
      target: { value: "Mat" },
    })
    fireEvent.click(within(popover).getByRole("button", { name: "Material" }))
    await waitFor(() => expect(query()).toMatchObject({ under: "M", status: "active" }))
    expect(screen.getByRole("button", { name: "Show only the terms below one term" })).toHaveTextContent(
      "Branch: Material"
    )
  })

  it("restores columns, sort and filters after a reload, and a write refetches the sorted page", async () => {
    const first = renderTable()
    await openMenu("Definition")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Hide column" }))
    await openMenu("Broader term")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sort Z–A" }))
    await waitFor(() => expect(query()).toMatchObject({ sort: "-broader" }))
    first.unmount()
    vi.mocked(listResources).mockClear()
    const second = renderTable()
    await waitFor(() => expect(query()).toMatchObject({ sort: "-broader", lang: "de" }))
    await waitFor(() => expect(columns()).toEqual(["Term", "Broader term", "Status"]))
    vi.mocked(listResources).mockClear()
    await act(() => invalidateResources(second.queryClient, "thes"))
    expect(query()).toMatchObject({ sort: "-broader" })
  })

  it("works when browser storage is blocked", async () => {
    // Only our keys: the theme provider reads storage too and is not part of this package.
    const { getItem, setItem } = Storage.prototype
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key: string) {
      if (key.startsWith("conserfairy:")) throw new Error("blocked")
      return getItem.call(this, key)
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key.startsWith("conserfairy:")) throw new Error("blocked")
      setItem.call(this, key, value)
    })
    renderTable()
    await openMenu("Definition")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sort A–Z" }))
    await waitFor(() => expect(query()).toMatchObject({ sort: "definition" }))
  })
})
