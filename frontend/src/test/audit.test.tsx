/**
 * Audit 2026-11: reproducing tests for confirmed defects (docs/audit/2026-11/). Each is `it.fails`, named after its finding, so
 * `make test` stays green and the fix flips it: turn `it.fails` into `it` in the package that fixes the finding.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { focusManager } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, getRecord, listSources, recordSchema, updateProfile, updateRecord } from "@/api/app/sdk.gen"
import type { ProfileOut, RecordOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { RecordEditor } from "@/components/records/record-editor"
import { useSession } from "@/hooks/use-session"
import { mergeRecords } from "@/lib/record-merge"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({
  getProfile: vi.fn(), updateProfile: vi.fn(), listSources: vi.fn(), getConcept: vi.fn(), getRecord: vi.fn(), updateRecord: vi.fn(),
  createRecord: vi.fn(), deleteRecord: vi.fn(), recordSchema: vi.fn(), recordIdentifiers: vi.fn(), recordShacl: vi.fn(),
}))
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const ONTO = "https://example.org/onto/"
const profile = (revision: number, title: string): ProfileOut => ({
  revision, widgets: { text: ["text", "textarea", "select", "checkbox"] }, ontology: { project: "onto", version: "1" },
  root_class: ONTO + "Doc", groups: [],
  fields: [{ path: [{ property: ONTO + "title" }], label: { en: title }, obligation: "optional", value_kind: "text", widget: "text", order: 10 }],
})

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
})

describe("AUDIT-20: form designer and a profile someone else saved meanwhile", () => {
  it("does not overwrite the other save: a refetch moves the revision but not the edited copy", async () => {
    vi.mocked(getProfile).mockResolvedValue({ data: profile(7, "Title") } as never)
    vi.mocked(updateProfile).mockImplementation(async ({ body }) => ({ data: { ...profile(9, "x"), ...body } }) as never)
    const project = projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "editor" })
    renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("button", { name: "Edit field: Title" })
    // Someone else renames the field (revision 8); the query refetches when the window gets the focus back.
    vi.mocked(getProfile).mockResolvedValue({ data: profile(8, "Renamed by a colleague") } as never)
    await act(async () => { focusManager.setFocused(false); focusManager.setFocused(true) })
    await waitFor(() => expect(getProfile).toHaveBeenCalledTimes(2))
    // The copy was clean, so the designer took over revision 8 (WP-074 D1); a changed copy would have kept revision 7.
    fireEvent.click(await screen.findByRole("button", { name: "Edit field: Renamed by a colleague" }))
    const panel = await screen.findByRole("dialog", { name: "Field settings" })
    fireEvent.click(within(panel).getByRole("radio", { name: /^Required\s*Must be filled in\./ }))
    fireEvent.keyDown(panel, { key: "Escape" })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalled())
    const body = vi.mocked(updateProfile).mock.calls[0][0].body as { revision: number; fields: { label: { en: string } }[] }
    // Either the save is based on revision 7 (the server answers 409), or it contains the colleague's change. Today: 8 + "Title".
    expect(body.revision === 7 || body.fields[0].label.en === "Renamed by a colleague").toBe(true)
  })
})

describe("AUDIT-21: browser draft and a record someone else saved meanwhile", () => {
  const ID = "6f1c1d2e-0000-4000-8000-000000000001"
  const record = (patch: Partial<RecordOut>): RecordOut => ({
    id: ID, type: ONTO + "Doc", data: { name: "A" }, issues: [], label: "A", created_by: "Jane",
    created_at: "2026-11-10T10:00:00.000Z", updated_at: "2026-11-10T10:00:00.000Z", ...patch })

  it("restoring a draft keeps what the other person saved after the draft was written", async () => {
    // The draft was written on top of {name: "A"}; since then a colleague added the note and saved. Drafts keep their base (WP-074).
    window.localStorage.setItem(`conserfairy.record-draft.doc.${ID}`, JSON.stringify({ data: { name: "my edit" },
      base: { data: { name: "A" }, updatedAt: "2026-11-10T10:00:00.000Z" }, savedAt: "2026-11-10T10:05:00Z" }))
    vi.mocked(getRecord).mockResolvedValue({ data: record({ data: { name: "A", note: "from a colleague" }, updated_at: "2026-11-10T11:00:00.000Z" }) } as never)
    vi.mocked(updateRecord).mockImplementation(async ({ body }) => ({ data: record({ data: body.data as never, updated_at: "t3" }) }) as never)
    const project = projectFixture({ slug: "doc", kind: "documentation", role: "editor",
      pinned_profile: { project: "kur-standard", version: "0.2", title: { en: "KuR" } } })
    renderWithProviders(<RecordEditor project={project} recordId={ID} />, { route: `/p/doc/records/${ID}` })
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateRecord).toHaveBeenCalled())
    const body = vi.mocked(updateRecord).mock.calls[0][0].body as { data: Record<string, unknown>; updated_at: string }
    // The save passes the optimistic lock (it carries the colleague's updated_at) and silently drops their note.
    expect(body.data.note).toBe("from a colleague")
  })
})

describe("AUDIT-22: three-way merge", () => {
  it("merges inside a section whose fields are called identifier, text, uri or ref", () => {
    // Record keys are local names of properties (ProfileTree), so `dcterms:identifier` gives the key "identifier".
    const base = { object: { identifier: "INV-1", note: "old" } }
    const mine = { object: { identifier: "INV-1", note: "mine" } }
    const theirs = { object: { identifier: "INV-2", note: "old" } }
    const result = mergeRecords(base, mine, theirs)
    expect(result.conflicts).toEqual([])
    expect(result.merged).toEqual({ object: { identifier: "INV-2", note: "mine" } })
  })
})
