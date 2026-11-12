/** WP-074 (ADR-0024): browser drafts keep their base version, restoring merges, the offer locks the form, a re-pin reloads the form. */
import { useState } from "react"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getRecord, listSources, recordSchema } from "@/api/app/sdk.gen"
import type { ProjectDetailOut, RecordOut } from "@/api/app/types.gen"
import { RecordEditor } from "@/components/records/record-editor"
import { RecordDraftStore } from "@/lib/record-drafts"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({
  getRecord: vi.fn(), createRecord: vi.fn(), updateRecord: vi.fn(), deleteRecord: vi.fn(), recordSchema: vi.fn(),
  recordIdentifiers: vi.fn(), listSources: vi.fn(), recordShacl: vi.fn(), getConcept: vi.fn(),
}))

const ID = "6f1c1d2e-0000-4000-8000-000000000001"
const URL = `/p/doc/records/${ID}`
const KEY = `conserfairy.record-draft.doc.${ID}`
const T1 = "2026-11-10T10:00:00.000Z"
const T2 = "2026-11-10T11:00:00.000Z"
const pinned = (version: string) => ({ project: "kur-standard", version, title: { en: "KuR profile" } })
const doc = (version = "0.2") => projectFixture({ slug: "doc", kind: "documentation", role: "editor", pinned_profile: pinned(version) })

function record(patch: Partial<RecordOut> = {}): RecordOut {
  return { id: ID, type: "https://example.org/onto/Doc", data: { name: "A" }, issues: [], label: "A", created_by: "Jane",
    created_at: T1, updated_at: T1, ...patch }
}

function storeDraft(data: Record<string, unknown>, base?: { data: Record<string, unknown>; updatedAt: string }) {
  window.localStorage.setItem(KEY, JSON.stringify({ data, ...(base ? { base } : {}), savedAt: "2026-11-10T10:05:00Z" }))
}

function open(project: ProjectDetailOut = doc()) {
  return renderWithProviders(<RecordEditor project={project} recordId={ID} />, { route: URL })
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(recordSchema).mockClear()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
})

describe("browser drafts keep their base version", () => {
  it("writes the form state together with the saved version it is based on", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    open()
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "typed" } })
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(KEY) ?? "null"))
      .toMatchObject({ data: { name: "typed" }, base: { data: { name: "A" }, updatedAt: T1 } }))
  })

  it("restores as before when nobody saved since the draft's base", async () => {
    storeDraft({ name: "mine" }, { data: { name: "A" }, updatedAt: T1 })
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }))
    expect(screen.getByLabelText("Name")).toHaveValue("mine")
    expect(screen.queryByText(/merged/)).toBeNull()
  })

  it("merges with what was saved since and says so", async () => {
    storeDraft({ name: "mine" }, { data: { name: "A" }, updatedAt: T1 })
    vi.mocked(getRecord).mockResolvedValue({ data: record({ data: { name: "A", note: "theirs" }, updated_at: T2 }) } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }))
    expect(await screen.findByText(/Their changes were merged with yours/)).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toHaveValue("mine")
    expect(screen.getByLabelText("Note")).toHaveValue("theirs")
  })

  it("asks when the draft and the newer save changed the same field", async () => {
    storeDraft({ name: "mine" }, { data: { name: "A" }, updatedAt: T1 })
    vi.mocked(getRecord).mockResolvedValue({ data: record({ data: { name: "theirs" }, updated_at: T2 }) } as never)
    open()
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }))
    const dialog = await screen.findByRole("dialog", { name: "Conflicting changes" })
    fireEvent.click(within(dialog).getByRole("radio", { name: /Theirs/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }))
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("theirs"))
  })

  it("offers an old draft without base as before, saying the record was saved after it (D2)", async () => {
    storeDraft({ name: "old" })
    vi.mocked(getRecord).mockResolvedValue({ data: record({ updated_at: T2 }) } as never)
    open()
    expect(await screen.findByText(/The record was saved again after these changes/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Restore" }))
    expect(screen.getByLabelText("Name")).toHaveValue("old")
  })

  it("keeps the form read-only while the draft offer is open (D4)", async () => {
    storeDraft({ name: "mine" }, { data: { name: "A" }, updatedAt: T1 })
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    open()
    await screen.findByRole("button", { name: "Restore" })
    expect(screen.getByLabelText("Name")).toHaveAttribute("readonly")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("readonly")
    expect(window.localStorage.getItem(KEY)).toBeNull()
  })

  it("logout clears drafts of the new format", () => {
    new RecordDraftStore("doc", ID).write({ name: "x" }, { data: {}, updatedAt: T1 })
    RecordDraftStore.clearAll()
    expect(window.localStorage.getItem(KEY)).toBeNull()
  })
})

describe("a re-pin under an open form (D3)", () => {
  function Harness() {
    const [project, setProject] = useState(doc("0.2"))
    return (
      <>
        <button type="button" onClick={() => setProject(doc("0.3"))}>re-pin</button>
        <RecordEditor project={project} recordId={ID} />
      </>
    )
  }

  it("reloads the form schemas, keeps the input and says the form version changed", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    renderWithProviders(<Harness />, { route: URL })
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "typed" } })
    expect(recordSchema).toHaveBeenCalledTimes(3)
    fireEvent.click(screen.getByRole("button", { name: "re-pin" }))
    await waitFor(() => expect(recordSchema).toHaveBeenCalledTimes(6))
    expect(await screen.findByText(/The form version of this project changed/)).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toHaveValue("typed")
  })
})
