import type { ReactNode } from "react"
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { App } from "@/App"
import { createRecord, getProject, getRecord, listRecords, listSources, recordSchema } from "@/api/app/sdk.gen"
import { getRecordQueryKey } from "@/api/app/@tanstack/react-query.gen"
import type { RecordOut } from "@/api/app/types.gen"
import { useRecordMutations } from "@/hooks/use-records"
import { useSession } from "@/hooks/use-session"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn(), useLogout: () => ({ logout: vi.fn() }) }))
vi.mock("@/api/app/sdk.gen")

/** WP-156: the linked lists of a record page and "+ add" with the back reference preset (generator output: `fixture.things`). */
const OBJ = "https://example.org/onto/Obj"
const INT = "https://example.org/onto/Intervention"
const project = (role: "editor" | "viewer" = "editor") =>
  projectFixture({
    slug: "x",
    kind: "documentation",
    origin: "new",
    role,
    pinned_profile: {
      project: "forms",
      version: "1",
      title: { en: "Forms" },
      class_forms: [
        { uri: OBJ, label: { en: "Object" } },
        { uri: INT, label: { en: "Intervention" } },
      ],
    },
  })
const TECHNICAL = /https?:|SHACL|\bURI\b|\b[a-z]+:[A-Z]\w+|\b[EP]\d+\b|\^/

function record(patch: Partial<RecordOut> = {}): RecordOut {
  return {
    id: "AB2345",
    type: OBJ,
    data: { name: "Vase", identifier: "INV-1" },
    issues: [],
    label: "Vase",
    status: "active",
    created_by: "Jane",
    created_at: "2026-11-10T10:00:00.000Z",
    updated_at: "2026-11-10T10:00:00.000Z",
    linked: { "^P31_has_modified": [{ id: "CD2345", type: INT, label: "Cleaning" }] },
    ...patch,
  }
}
const intervention = record({
  id: "EF2345",
  type: INT,
  data: { name: "Gluing", P31_has_modified: { ref: "AB2345" } },
  label: "Gluing",
  linked: {},
})

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(getProject).mockResolvedValue({ data: project(), response: { status: 200 } } as never)
  vi.mocked(recordSchema).mockImplementation(async ({ query }) => {
    const name = query!.class === INT ? "intervention" : "object"
    return { data: fixture.things[name][query!.kind!] } as never
  })
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(listRecords).mockResolvedValue({ data: { count: 0, items: [] } } as never)
  vi.mocked(getRecord).mockImplementation(
    async ({ path }) => ({ data: path.record_id === "AB2345" ? record() : intervention }) as never
  )
})

describe("linked lists on the record page", () => {
  it("lists the linked records by name under their list, each a link to its page, in plain words", async () => {
    const { container } = renderWithProviders(<App />, { route: "/p/x/records/AB2345" })
    const list = await screen.findByRole("region", { name: "Interventions" })
    expect(within(list).getByRole("link", { name: "Cleaning" })).toHaveAttribute("href", "/p/x/records/CD2345")
    const add = within(list).getByRole("link", { name: "Add to “Interventions”" })
    const href = new URL(add.getAttribute("href")!, "http://h")
    expect(href.pathname).toBe("/p/x/records/new")
    expect(Object.fromEntries(href.searchParams)).toEqual({ class: INT, link: "P31_has_modified", to: "AB2345" })
    expect(container).not.toHaveTextContent(TECHNICAL)
  })

  it("says when a list is empty and offers no “add” to readers", async () => {
    vi.mocked(getProject).mockResolvedValue({ data: project("viewer"), response: { status: 200 } } as never)
    vi.mocked(getRecord).mockResolvedValue({ data: record({ linked: { "^P31_has_modified": [] } }) } as never)
    renderWithProviders(<App />, { route: "/p/x/records/AB2345" })
    const list = await screen.findByRole("region", { name: "Interventions" })
    expect(within(list).getByText("None yet.")).toBeInTheDocument()
    expect(within(list).queryByRole("link", { name: /Add/ })).toBeNull()
  })

  it("“+ add” opens the intervention form with the object preset; the object page then lists it", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: intervention } as never)
    const { router } = renderWithProviders(<App />, { route: "/p/x/records/AB2345" })
    fireEvent.click(await screen.findByRole("link", { name: "Add to “Interventions”" }))
    expect(await screen.findByRole("heading", { name: "New Intervention" })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Gluing" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0].body).toEqual({
      data: { name: "Gluing", P31_has_modified: { ref: "AB2345" } },
      class: INT,
      notation: null,
    })
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/x/records/EF2345"))
    const linked = record().linked!["^P31_has_modified"]
    vi.mocked(getRecord).mockResolvedValue({
      data: record({
        linked: { "^P31_has_modified": [...linked, { id: "EF2345", type: INT, label: "Gluing" }] },
      }),
    } as never)
    await act(() => router.navigate("/p/x/records/AB2345"))
    const list = await screen.findByRole("region", { name: "Interventions" })
    expect(await within(list).findByRole("link", { name: "Gluing" })).toBeInTheDocument()
  })

  it("ignores a preset that names no back reference of the form", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: intervention } as never)
    renderWithProviders(<App />, { route: `/p/x/records/new?class=${encodeURIComponent(INT)}&link=name&to=AB2345` })
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Gluing" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0].body.data).toEqual({ name: "Gluing" })
  })

  it("creating a child invalidates the cached parent record (its `linked` and issues change)", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: intervention } as never)
    const queryClient = new QueryClient()
    const key = getRecordQueryKey({ path: { slug: "x", record_id: "AB2345" } })
    queryClient.setQueryData(key, record())
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useRecordMutations("x"), { wrapper })
    await act(() => result.current.create.mutateAsync({ data: intervention.data, cls: INT }))
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })
})
