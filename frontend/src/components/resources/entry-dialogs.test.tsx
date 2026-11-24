import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  deleteResource,
  deprecateResource,
  getResource,
  listResources,
  registryProperties,
  resourceTree,
} from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { ConceptsView } from "@/components/vocabulary/concepts-view"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const PROPS = [
  {
    name: "prefLabel",
    iri: "http://www.w3.org/2004/02/skos/core#prefLabel",
    group: "skos",
    kind: "literal",
    lang: true,
    multi: false,
    visible: true,
    derived: false,
    csv_header: "prefLabel",
  },
]
const VOCAB = projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", role: "editor" })
const concept = (patch: Partial<ResourceOut> = {}): ResourceOut => ({
  local_id: "M",
  uri: "https://example.org/thes/M",
  type: "skos:Concept",
  status: "active",
  replaced_by: null,
  data: { prefLabel: { en: "Metal" } },
  created_at: "",
  updated_at: "t1",
  ...patch,
})
const TREE = [
  { local_id: "R", label: "Werkstoffe", parent: null, status: "active" },
  { local_id: "M", label: "Metal", parent: "R", status: "active" },
  { local_id: "E", label: "Eisen", parent: "R", status: "active" },
]

beforeEach(() => {
  vi.mocked(registryProperties).mockResolvedValue({ data: PROPS } as never)
  vi.mocked(resourceTree).mockResolvedValue({ data: TREE } as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: 0, items: [] } } as never)
  vi.mocked(getResource).mockImplementation(
    async ({ query }) =>
      ({
        data: query.local_id === "E" ? concept({ local_id: "E", data: { prefLabel: { en: "Eisen" } } }) : concept(),
      }) as never
  )
})

const open = (project = VOCAB) => renderWithProviders(<ConceptsView project={project} />, { route: "/?item=M" })
const choose = async (item: string) => {
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "More actions for this entry" }))
  await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: item }))
  return user
}

describe("marking an entry as no longer in use", () => {
  it("sends the chosen replacement with the version read; the detail then shows badge and replacement", async () => {
    vi.mocked(deprecateResource).mockResolvedValue({
      data: concept({ status: "deprecated", replaced_by: { ref: "E" } }),
    } as never)
    open()
    await choose("No longer in use…")
    const dialog = screen.getByRole("dialog", { name: "Mark as no longer in use" })
    fireEvent.change(within(dialog).getByRole("searchbox"), { target: { value: "Eis" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Eisen E" }))
    vi.mocked(getResource).mockResolvedValue({
      data: concept({ status: "deprecated", replaced_by: { ref: "E" }, updated_at: "t2" }),
    } as never)
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as no longer in use" }))
    await waitFor(() => expect(deprecateResource).toHaveBeenCalled())
    const call = vi.mocked(deprecateResource).mock.calls[0][0]
    expect(call.query).toEqual({ local_id: "M" })
    expect(call.body).toEqual({ replaced_by: { ref: "E" }, updated_at: "t1" })
    expect(await screen.findByText("no longer in use")).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Mark as no longer in use" })).toBeNull()
    expect(screen.getByText(/Replaced by/).parentElement).toHaveTextContent("Eisen")
  })

  it("a stale version opens the conflict dialog; after reload the next try sends the newer version", async () => {
    vi.mocked(deprecateResource).mockRejectedValueOnce({
      detail: "stale",
      code: "resource.stale",
      current: concept({ updated_at: "t3" }),
    })
    vi.mocked(deprecateResource).mockResolvedValueOnce({ data: concept({ status: "deprecated" }) } as never)
    open()
    await choose("No longer in use…")
    fireEvent.click(screen.getByRole("button", { name: "Mark as no longer in use" }))
    expect(await screen.findByRole("alertdialog", { name: "Someone else changed this entry" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    fireEvent.click(await screen.findByRole("button", { name: "Mark as no longer in use" }))
    await waitFor(() => expect(deprecateResource).toHaveBeenCalledTimes(2))
    expect(vi.mocked(deprecateResource).mock.calls[1][0].body).toEqual({ replaced_by: null, updated_at: "t3" })
  })
})

describe("deleting an entry", () => {
  it("removes an unpublished entry: the panel closes, tree and table are fetched again", async () => {
    vi.mocked(deleteResource).mockResolvedValue({ data: undefined } as never)
    open()
    await choose("Delete…")
    const treeCalls = vi.mocked(resourceTree).mock.calls.length
    const tableCalls = vi.mocked(listResources).mock.calls.length
    vi.mocked(resourceTree).mockResolvedValue({ data: TREE.filter((n) => n.local_id !== "M") } as never)
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    await waitFor(() => expect(deleteResource).toHaveBeenCalled())
    expect(vi.mocked(deleteResource).mock.calls[0][0].query).toEqual({ local_id: "M" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(vi.mocked(resourceTree).mock.calls.length).toBeGreaterThan(treeCalls))
    expect(vi.mocked(listResources).mock.calls.length).toBeGreaterThan(tableCalls)
    expect(vi.mocked(getResource).mock.calls.filter(([options]) => options.query.local_id === "M")).toHaveLength(1)
  })

  it("lists the entries that still refer to it by label; a click opens one", async () => {
    vi.mocked(deleteResource).mockRejectedValue({
      detail: "Other resources still reference this one; deprecate it instead.",
      code: "resource.referenced",
      params: {},
      errors: ["E"],
      items: [{ text: "E" }],
    })
    open()
    await choose("Delete…")
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect(
      await screen.findByText("Other entries still refer to this one; mark it as no longer in use instead.")
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled()
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Eisen" }))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await waitFor(() => expect(getResource).toHaveBeenCalledWith(expect.objectContaining({ query: { local_id: "E" } })))
  })

  it("shows the translated refusal for a published entry", async () => {
    vi.mocked(deleteResource).mockRejectedValue({
      detail: "This resource is part of a release; deprecate it instead.",
      code: "resource.released",
      params: {},
    })
    open()
    await choose("Delete…")
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect(
      await screen.findByText("This entry is part of a published version; mark it as no longer in use instead.")
    ).toBeInTheDocument()
    expect(screen.queryByText(/deprecate it instead/)).toBeNull()
  })
})

it("viewers get neither action", async () => {
  open(projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", role: "viewer" }))
  expect(await screen.findByRole("heading", { name: "Metal" })).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: "More actions for this entry" })).toBeNull()
})
