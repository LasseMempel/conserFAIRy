import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  createRecord, getRecord, listProjects, listRecords, listReleases, listSources, pinProfile, recordSchema, recordShacl, recordsShacl,
  updateRecord,
} from "@/api/app/sdk.gen"
import type { RecordOut } from "@/api/app/types.gen"
import { ReleaseList } from "@/components/project/release-list"
import { PinnedProfile } from "@/components/records/pin-profile"
import { RecordEditor } from "@/components/records/record-editor"
import { RecordList } from "@/components/records/record-list"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({
  listRecords: vi.fn(), getRecord: vi.fn(), createRecord: vi.fn(), updateRecord: vi.fn(), deleteRecord: vi.fn(), recordSchema: vi.fn(),
  recordIdentifiers: vi.fn(), listSources: vi.fn(), listProjects: vi.fn(), listReleases: vi.fn(), pinProfile: vi.fn(),
  recordShacl: vi.fn(), recordsShacl: vi.fn(),
}))

const ID = "6f1c1d2e-0000-4000-8000-000000000001"
const PINNED = { project: "kur-standard", version: "0.2", title: { en: "KuR profile" } }
const doc = (patch = {}) => projectFixture({ slug: "doc", kind: "documentation", role: "editor", pinned_profile: PINNED, ...patch })

function record(patch: Partial<RecordOut> = {}): RecordOut {
  return { id: ID, type: "https://example.org/onto/Doc", data: { name: "A" }, issues: [], label: "A", created_by: "Jane",
    created_at: "2026-11-10T10:00:00.000Z", updated_at: "2026-11-10T10:00:00.000Z", ...patch }
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
})

describe("RecordList", () => {
  it("shows labels and issue badges, filters by hint level", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record({ issues: [
      { path: "/name", level: "warning", code: "field.missing", message: "issues.field_missing" },
      { path: "/x", level: "info", code: "reference.identifier", message: "issues.reference_identifier" },
    ] })] } } as never)
    renderWithProviders(<RecordList project={doc()} />)
    expect(await screen.findByRole("link", { name: "A" })).toHaveAttribute("href", `/p/doc/records/${ID}`)
    expect(screen.getByText("1 warning")).toBeInTheDocument()
    expect(screen.getByText("1 note")).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Hints" }), { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "With warnings" }))
    await waitFor(() => expect(vi.mocked(listRecords).mock.calls.at(-1)![0]).toMatchObject({ query: { issues: "warning" } }))
  })

  it("no new record without a pinned profile", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 0, items: [] } } as never)
    renderWithProviders(<RecordList project={doc({ pinned_profile: null })} />)
    expect(await screen.findByText("Pin a profile release first; the form is generated from it.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "New record" })).toBeDisabled()
  })
})

describe("RecordEditor", () => {
  it("saves a new empty record (warnings only)", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ data: {}, label: null }) } as never)
    renderWithProviders(<RecordEditor project={doc()} />)
    fireEvent.click(await screen.findByRole("button", { name: "Save" }))
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0]).toMatchObject({ path: { slug: "doc" }, body: { data: {} } })
  })

  it("blocks saving on structure errors", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record({ data: { name: "A", count: "x" } }) } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    expect(await screen.findByText("Fix the marked fields before saving.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("merges a concurrent change to another field and saves on the new version", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(updateRecord)
      .mockRejectedValueOnce({ detail: "This record was changed by someone else.", current: { data: { name: "A", note: "theirs" }, updated_at: "t2" } })
      .mockResolvedValueOnce({ data: record({ data: { name: "B", note: "theirs" }, updated_at: "t3" }) } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "B" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText(/Their changes were merged with yours/)).toBeInTheDocument()
    expect(screen.getByLabelText("Note")).toHaveValue("theirs")
    expect(screen.getByLabelText("Name")).toHaveValue("B")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateRecord).toHaveBeenCalledTimes(2))
    expect(vi.mocked(updateRecord).mock.calls[1][0]).toMatchObject({ body: { data: { name: "B", note: "theirs" }, updated_at: "t2" } })
  })

  it("asks which value to keep when both changed the same field", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(updateRecord).mockRejectedValueOnce({ detail: "changed", current: { data: { name: "C" }, updated_at: "t2" } })
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "B" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    const dialog = await screen.findByRole("dialog", { name: "Conflicting changes" })
    fireEvent.click(within(dialog).getByRole("radio", { name: /Theirs/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }))
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("C"))
  })

  it("viewers read without a save button", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    renderWithProviders(<RecordEditor project={doc({ role: "viewer" })} recordId={ID} />)
    expect(await screen.findByText("You can read this record but not edit it.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
  })
})

describe("PinnedProfile", () => {
  it("owners pin a profile release; records that do not fit are listed", async () => {
    vi.mocked(listProjects).mockResolvedValue({ data: [projectFixture({ slug: "kur-standard", kind: "profile", title: { en: "KuR profile" } })] } as never)
    vi.mocked(listReleases).mockResolvedValue({ data: [{ version: "0.2", created_at: "2026-11-10T10:00:00Z", created_by: null }] } as never)
    vi.mocked(pinProfile).mockRejectedValue({ detail: "Some records do not fit the structure of this profile release.", errors: [`${ID} (A): /: x`] })
    renderWithProviders(<PinnedProfile project={doc({ role: "owner", pinned_profile: null })} />)
    fireEvent.click(screen.getByRole("button", { name: "Pin profile" }))
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Profile" }), { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "KuR profile (kur-standard)" }))
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Release" }), { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "0.2" }))
    fireEvent.click(screen.getByRole("button", { name: "Pin" }))
    await waitFor(() => expect(pinProfile).toHaveBeenCalled())
    expect(vi.mocked(pinProfile).mock.calls[0][0]).toMatchObject({ path: { slug: "doc" }, body: { profile: "kur-standard", version: "0.2" } })
    expect(await screen.findByText(`${ID} (A): /: x`)).toBeInTheDocument()
  })

  it("non-owners see the pinned profile only", () => {
    renderWithProviders(<PinnedProfile project={doc()} />)
    expect(screen.getByText("KuR profile")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /profile/i })).toBeNull()
  })
})

describe("Exports and SHACL report (WP-025)", () => {
  it("record page: RDF downloads and an on-demand report mapped to field labels", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(recordShacl).mockResolvedValue({ data: { conforms: false, results: [
      { record: ID, pointer: "/P70_documents@Part", severity: "violation", message: "Less than 1 values", path: "http://x/P70", focus: null },
    ] } } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    expect(await screen.findByRole("link", { name: "Turtle" })).toHaveAttribute("href", `/api/projects/doc/records/${ID}/export?format=ttl`)
    expect(screen.getByRole("link", { name: "JSON-LD" })).toHaveAttribute("href", `/api/projects/doc/records/${ID}/export?format=jsonld`)
    expect(recordShacl).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Check against the profile's shapes" }))
    const report = await screen.findByRole("region", { name: "SHACL report" })
    expect(await within(report).findByText("1 finding (never blocks saving or export)")).toBeInTheDocument()
    expect(within(report).getByRole("button", { name: "Part" })).toBeInTheDocument()
    expect(within(report).getByText("Violation")).toBeInTheDocument()
  })

  it("record list: download all and a project report that links records", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record()] } } as never)
    vi.mocked(recordsShacl).mockResolvedValue({ data: { conforms: true, results: [] } } as never)
    renderWithProviders(<RecordList project={doc()} />)
    expect((await screen.findAllByRole("link", { name: "Turtle" }))[0]).toHaveAttribute("href", "/api/projects/doc/export?format=ttl")
    fireEvent.click(screen.getByRole("button", { name: "Check against the profile's shapes" }))
    expect(await screen.findByText("The data conforms to the profile's shapes.")).toBeInTheDocument()
  })

  it("documentation releases offer RDF next to JSON", async () => {
    vi.mocked(listReleases).mockResolvedValue({ data: [{ version: "1", created_at: "2026-11-10T10:00:00Z", created_by: null }] } as never)
    renderWithProviders(<ReleaseList slug="doc" kind="documentation" />)
    expect(await screen.findByRole("link", { name: "Turtle" })).toHaveAttribute("href", "/api/projects/doc/releases/1/export?format=ttl")
    expect(screen.getByRole("link", { name: "Download (JSON)" })).toBeInTheDocument()
  })
})

describe("Unsaved changes (WP-024 follow-up)", () => {
  const url = `/p/doc/records/${ID}`
  const draftKey = `conserfairy.record-draft.doc.${ID}`

  it("asks before leaving, also on browser back; staying keeps the input", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    const { router } = renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, { route: url, history: ["/p/doc/records"] })
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "unsaved" } })
    await act(() => router.navigate(-1))
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" })
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }))
    expect(router.state.location.pathname).toBe(url)
    expect(screen.getByLabelText("Name")).toHaveValue("unsaved")
    await act(() => router.navigate("/p/doc/records"))
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/doc/records"))
  })

  it("keeps a browser draft and offers it when the record is opened again", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    const first = renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, { route: url })
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "draft text" } })
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(draftKey) ?? "null")?.data).toEqual({ name: "draft text" }))
    first.unmount()
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, { route: url })
    expect(await screen.findByText(/Unsaved changes from .* were found in this browser/)).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toHaveValue("A")
    fireEvent.click(screen.getByRole("button", { name: "Restore" }))
    expect(screen.getByLabelText("Name")).toHaveValue("draft text")
  })

  it("saving removes the draft", async () => {
    window.localStorage.setItem(draftKey, JSON.stringify({ data: { name: "old draft" }, savedAt: "2026-11-10T09:00:00Z" }))
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(updateRecord).mockResolvedValue({ data: record({ data: { name: "old draft" }, updated_at: "t2" }) } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, { route: url })
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(window.localStorage.getItem(draftKey)).toBeNull())
  })
})

