/** WP-189: a record is marked as no longer in use with the shared dialog, its replacement picked like a linked thing (ADR-0031 § 4). */
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Route, Routes } from "react-router-dom"
import {
  deprecateRecord,
  getProject,
  getRecord,
  listProjects,
  listSources,
  recordConnections,
  recordSchema,
  searchRecords,
} from "@/api/app/sdk.gen"
import type { RecordOut } from "@/api/app/types.gen"
import { RecordPage } from "@/pages/RecordPage"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const ID = "K7P2QX"
const NEXT = "M3R8TW"
const DOC = "https://example.org/onto/Doc"
const NS = "https://w3id.org/cfy/doc/"
const PINNED = {
  project: "kur-standard",
  version: "0.2",
  title: { en: "KuR profile" },
  class_forms: [{ uri: DOC, label: { en: "Document" } }],
}
const T1 = "2026-11-10T10:00:00.000Z"
const T2 = "2026-11-10T11:00:00.000Z"
let role: "editor" | "contributor" = "editor"
const doc = () =>
  projectFixture({ slug: "doc", kind: "documentation", role, pinned_profile: PINNED, effective_namespace: NS })

vi.mock("@/hooks/use-project-context", () => ({ useProjectContext: () => doc() }))

function record(patch: Partial<RecordOut> = {}): RecordOut {
  return {
    id: ID,
    type: DOC,
    data: { name: "A" },
    issues: [],
    label: "A",
    status: "active",
    created_by: "Jane",
    created_at: T1,
    updated_at: T1,
    ...patch,
  }
}

function open() {
  return renderWithProviders(
    <Routes>
      <Route path="/p/:slug/records/:recordId" element={<RecordPage />} />
    </Routes>,
    { route: `/p/doc/records/${ID}` }
  )
}

async function chooseDeprecate() {
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "More actions" }))
  await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "No longer in use…" }))
  return screen.getByRole("dialog", { name: "Mark as no longer in use" })
}

beforeEach(() => {
  role = "editor"
  window.localStorage.clear()
  vi.mocked(deprecateRecord).mockReset()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(recordConnections).mockResolvedValue({ data: { groups: [] } } as never)
  vi.mocked(getProject).mockResolvedValue({ data: doc(), response: { status: 200 } } as never)
  vi.mocked(listProjects).mockResolvedValue({ data: [] } as never)
  vi.mocked(getRecord).mockImplementation(
    async (options) =>
      ({ data: options.path.record_id === NEXT ? record({ id: NEXT, label: "Vase (new)" }) : record() }) as never
  )
  vi.mocked(searchRecords).mockResolvedValue({
    data: [
      {
        group: "project",
        hits: [{ uri: NS + NEXT, label: "Vase (new)", project_title: { en: "Doc" }, class_label: { en: "Document" } }],
      },
    ],
  } as never)
})

describe("marking a record as no longer in use (WP-189)", () => {
  it("sends the picked record of this project as {ref} with the version read; the record is then read-only", async () => {
    vi.mocked(deprecateRecord).mockResolvedValue({
      data: record({ status: "deprecated", replaced_by: { ref: NEXT }, updated_at: T2 }),
    } as never)
    open()
    const dialog = await chooseDeprecate()
    fireEvent.change(within(dialog).getByLabelText("Replaced by (optional)"), { target: { value: "Vase" } })
    fireEvent.click(await within(dialog).findByRole("button", { name: "Vase (new)" }))
    vi.mocked(getRecord).mockImplementation(
      async (options) =>
        ({
          data:
            options.path.record_id === NEXT
              ? record({ id: NEXT, label: "Vase (new)" })
              : record({ status: "deprecated", replaced_by: { ref: NEXT }, updated_at: T2 }),
        }) as never
    )
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as no longer in use" }))
    await waitFor(() => expect(deprecateRecord).toHaveBeenCalled())
    expect(vi.mocked(deprecateRecord).mock.calls[0][0]).toMatchObject({
      path: { slug: "doc", record_id: ID },
      body: { replaced_by: { ref: NEXT }, updated_at: T1 },
    })
    expect(await screen.findByRole("link", { name: "Vase (new)" })).toHaveAttribute("href", `/p/doc/records/${NEXT}`)
    expect(screen.queryByRole("dialog", { name: "Mark as no longer in use" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
  })

  it("without a replacement sends none and says the record is no longer in use", async () => {
    vi.mocked(deprecateRecord).mockResolvedValue({ data: record({ status: "deprecated" }) } as never)
    open()
    const dialog = await chooseDeprecate()
    vi.mocked(getRecord).mockResolvedValue({ data: record({ status: "deprecated", updated_at: T2 }) } as never)
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as no longer in use" }))
    await waitFor(() => expect(deprecateRecord).toHaveBeenCalled())
    expect(vi.mocked(deprecateRecord).mock.calls[0][0].body).toEqual({ replaced_by: null, updated_at: T1 })
    expect(await screen.findByText("This record is no longer in use.")).toBeInTheDocument()
  })

  it("a stale version opens the conflict dialog; after reload the next try sends the newer version", async () => {
    vi.mocked(deprecateRecord).mockRejectedValueOnce({
      detail: "stale",
      code: "record.stale",
      current: { data: { name: "A" }, updated_at: T2 },
    })
    vi.mocked(deprecateRecord).mockResolvedValueOnce({ data: record({ status: "deprecated" }) } as never)
    open()
    const dialog = await chooseDeprecate()
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as no longer in use" }))
    fireEvent.click(await screen.findByRole("button", { name: "Reload" }))
    fireEvent.click(await within(dialog).findByRole("button", { name: "Mark as no longer in use" }))
    await waitFor(() => expect(deprecateRecord).toHaveBeenCalledTimes(2))
    expect(vi.mocked(deprecateRecord).mock.calls[1][0].body).toEqual({ replaced_by: null, updated_at: T2 })
  })

  it("is not offered to a contributor", async () => {
    role = "contributor"
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "More actions" }))
    expect(within(screen.getByRole("menu")).queryByRole("menuitem", { name: "No longer in use…" })).toBeNull()
  })

  it("a record replaced by a thing elsewhere names it by its address", async () => {
    vi.mocked(getRecord).mockResolvedValue({
      data: record({ status: "deprecated", replaced_by: { uri: "https://example.org/things/1" } }),
    } as never)
    open()
    expect(await screen.findByRole("link", { name: "https://example.org/things/1" })).toHaveAttribute(
      "href",
      "https://example.org/things/1"
    )
    expect(screen.getByText("Replaced by")).toBeInTheDocument()
  })
})
