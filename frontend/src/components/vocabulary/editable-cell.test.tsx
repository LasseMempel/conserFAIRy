import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Query } from "@tanstack/react-query"
import { listResources, registryProperties, updateResource } from "@/api/app/sdk.gen"
import type { PropertyOut } from "@/api/app/types.gen"
import { ConceptTable } from "@/components/vocabulary/concept-table"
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
]
const TREE = buildTree([
  { local_id: "M", label: "Material", parent: null, status: "active" },
  { local_id: "E", label: "Eisen", parent: "M", status: "active" },
  { local_id: "H", label: "Holz", parent: "M", status: "active" },
])
const DATA = {
  prefLabel: { de: "Holz", en: "Wood" },
  altLabel: { de: ["Nutzholz"] },
  definition: { de: "Faserstoff", en: "Fibrous" },
  broader: { ref: "M" },
}
const HOLZ = {
  local_id: "H",
  uri: "https://example.org/H",
  type: "skos:Concept",
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "2026-11-13T10:00:00Z",
  data: DATA,
}
const sent = () => vi.mocked(updateResource).mock.lastCall?.[0]

function renderTable(mayEdit: (id: string) => boolean = () => true) {
  return renderWithProviders(
    <ConceptTable slug="thes" lang="de" languages={["de", "en"]} tree={TREE} onSelect={vi.fn()} mayEdit={mayEdit} />
  )
}
const showColumns = (columns: string[]) =>
  window.localStorage.setItem("conserfairy:table:thes", JSON.stringify({ v: 1, columns }))
const edit = async (label: string) => fireEvent.click(await screen.findByRole("button", { name: `Edit ${label}` }))

beforeEach(() => {
  vi.mocked(registryProperties).mockResolvedValue({ data: PROPERTIES } as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: 1, items: [HOLZ] } } as never)
  vi.mocked(updateResource).mockImplementation(
    async (options) => ({ data: { ...HOLZ, data: options.body.data, updated_at: "t2" } }) as never
  )
})

afterEach(() => {
  window.localStorage.clear()
  vi.clearAllMocks()
})

describe("EditableCell", () => {
  it("types a definition in the cell; Enter saves the whole entry with its version", async () => {
    renderTable()
    await edit("Definition (German)")
    const input = screen.getByRole("textbox", { name: "Definition (German)" })
    expect(input).toHaveValue("Faserstoff")
    vi.mocked(listResources).mockResolvedValue({
      data: { count: 1, items: [{ ...HOLZ, data: { ...DATA, definition: { de: "Holzfaser", en: "Fibrous" } } }] },
    } as never)
    fireEvent.change(input, { target: { value: "Holzfaser" } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(await screen.findByText("Holzfaser")).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: "Definition (German)" })).toBeNull()
    expect(sent()).toMatchObject({
      path: { slug: "thes" },
      query: { local_id: "H" },
      body: { updated_at: "2026-11-13T10:00:00Z" },
    })
    expect(sent()?.body.data).toEqual({ ...DATA, definition: { de: "Holzfaser", en: "Fibrous" } })
  })

  it("Esc cancels without saving", async () => {
    renderTable()
    await edit("Definition (German)")
    const input = screen.getByRole("textbox", { name: "Definition (German)" })
    fireEvent.change(input, { target: { value: "Anders" } })
    fireEvent.keyDown(input, { key: "Escape" })
    expect(screen.queryByRole("textbox", { name: "Definition (German)" })).toBeNull()
    expect(screen.getByText("Faserstoff")).toBeInTheDocument()
    expect(updateResource).not.toHaveBeenCalled()
  })

  it("finds the parent by label (hits show the code) and saves it as reference", async () => {
    renderTable()
    await edit("Broader term")
    const popover = await screen.findByRole("dialog", { name: "Broader term" })
    fireEvent.click(within(popover).getByRole("button", { name: "Remove: Broader term 1" }))
    fireEvent.change(within(popover).getByRole("searchbox"), { target: { value: "Ho" } })
    expect(within(popover).queryByRole("button", { name: "Holz H" })).toBeNull()
    fireEvent.change(within(popover).getByRole("searchbox"), { target: { value: "Eis" } })
    fireEvent.click(within(popover).getByRole("button", { name: "Eisen E" }))
    fireEvent.click(within(popover).getByRole("button", { name: "Save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(sent()?.body.data.broader).toEqual({ ref: "E" })
  })

  it("adds and removes other names in a popover", async () => {
    showColumns(["altLabel"])
    renderTable()
    await edit("Other names (German)")
    const popover = await screen.findByRole("dialog", { name: "Other names (German)" })
    fireEvent.click(within(popover).getByRole("button", { name: /^Add/ }))
    fireEvent.change(within(popover).getByRole("textbox", { name: "Other names (German) 2" }), {
      target: { value: "Bauholz" },
    })
    fireEvent.click(within(popover).getByRole("button", { name: "Remove: Other names (German) 1" }))
    fireEvent.click(within(popover).getByRole("button", { name: "Save" }))
    await waitFor(() => expect(sent()?.body.data.altLabel).toEqual({ de: ["Bauholz"] }))
  })

  it("offers no editing without the right, nor in derived columns, the code or the status", async () => {
    showColumns(["narrower", "notation", "status", "definition"])
    const { unmount } = renderTable()
    expect(await screen.findByRole("button", { name: "Edit Definition (German)" })).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: /^Edit / })).toHaveLength(1)
    unmount()
    renderTable(() => false)
    expect(await screen.findByText("Faserstoff")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Edit / })).toBeNull()
  })

  it("a stale save meets the conflict dialog and the table is fetched again", async () => {
    vi.mocked(updateResource).mockRejectedValue({
      detail: "stale",
      code: "resource.stale",
      current: { ...HOLZ, updated_at: "t3" },
    })
    renderTable()
    await edit("Definition (German)")
    const calls = vi.mocked(listResources).mock.calls.length
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Definition (German)" }), { key: "Enter" })
    expect(await screen.findByRole("alertdialog", { name: "Someone else changed this entry" })).toBeInTheDocument()
    await waitFor(() => expect(vi.mocked(listResources).mock.calls.length).toBeGreaterThan(calls))
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Definition (German)" })).toBeNull())
  })

  it("a save refreshes the table pages, the tree and the open detail panel", async () => {
    const { queryClient } = renderTable()
    const invalidate = vi.spyOn(queryClient, "invalidateQueries")
    await edit("Definition (German)")
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Definition (German)" }), { key: "Enter" })
    await waitFor(() => expect(invalidate).toHaveBeenCalled())
    const predicate = (invalidate.mock.calls[0][0] as { predicate: (query: Query) => boolean }).predicate
    const query = (_id: string) => ({ queryKey: [{ _id, path: { slug: "thes" } }] }) as unknown as Query
    expect(["listResources", "resourceTree", "getResource"].map((id) => predicate(query(id)))).toEqual([
      true,
      true,
      true,
    ])
  })

  it("on a filtered page the row stays in place until the page is fetched again", async () => {
    window.localStorage.setItem(
      "conserfairy:table:thes",
      JSON.stringify({ v: 1, columns: ["definition"], missing: "definition" })
    )
    vi.mocked(listResources).mockResolvedValue({
      data: { count: 1, items: [{ ...HOLZ, data: { prefLabel: { de: "Holz" } } }] },
    } as never)
    let finish = () => {}
    vi.mocked(updateResource).mockImplementation(
      ((options: { body: { data: unknown } }) =>
        new Promise((resolve) => {
          finish = () => resolve({ data: { ...HOLZ, data: options.body.data } })
        })) as never
    )
    renderTable()
    await edit("Definition (German)")
    const input = screen.getByRole("textbox", { name: "Definition (German)" })
    fireEvent.change(input, { target: { value: "Faserstoff" } })
    fireEvent.keyDown(input, { key: "Enter" })
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(screen.getByRole("button", { name: "Holz" })).toBeInTheDocument()
    expect(input).toBeDisabled()
    vi.mocked(listResources).mockResolvedValue({ data: { count: 0, items: [] } } as never)
    finish()
    await waitFor(() => expect(screen.queryByRole("button", { name: "Holz" })).toBeNull())
    expect(screen.getByText("Nothing here yet.")).toBeInTheDocument()
  })
})
