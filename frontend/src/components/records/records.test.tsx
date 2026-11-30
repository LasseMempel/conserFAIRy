import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { Route, Routes } from "react-router-dom"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  createRecord,
  getProject,
  getRecord,
  listProjects,
  listRecords,
  listReleases,
  listSources,
  pinProfile,
  recordConnections,
  recordSchema,
  recordShacl,
  recordsShacl,
  updateRecord,
} from "@/api/app/sdk.gen"
import type { Issue, RecordOut } from "@/api/app/types.gen"
import { ReleaseList } from "@/components/project/release-list"
import { PinnedProfile } from "@/components/records/pin-profile"
import { RecordEditor } from "@/components/records/record-editor"
import { RecordList } from "@/components/records/record-list"
import { ProjectLayout } from "@/layouts/ProjectLayout"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const ID = "K7P2QX" // a notation (ADR-0031)
const DOC = "https://example.org/onto/Doc"
const PINNED = {
  project: "kur-standard",
  version: "0.2",
  title: { en: "KuR profile" },
  class_forms: [{ uri: DOC, label: { en: "Document" } }],
}
const doc = (patch = {}) =>
  projectFixture({ slug: "doc", kind: "documentation", role: "editor", pinned_profile: PINNED, ...patch })

function record(patch: Partial<RecordOut> = {}): RecordOut {
  return {
    id: ID,
    type: DOC,
    data: { name: "A" },
    issues: [],
    label: "A",
    status: "active",
    created_by: "Jane",
    created_at: "2026-11-10T10:00:00.000Z",
    updated_at: "2026-11-10T10:00:00.000Z",
    ...patch,
  }
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(recordConnections).mockResolvedValue({ data: { groups: [] } } as never)
})

describe("RecordList", () => {
  const ISSUES: Issue[] = [
    { path: "/name", level: "violation", code: "field.missing", message: "issues.field_missing" },
    { path: "/x", level: "warning", code: "reference.identifier", message: "issues.reference_identifier" },
  ]

  it("shows labels and issue badges by level: violation destructive, warning muted", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record({ issues: ISSUES })] } } as never)
    renderWithProviders(<RecordList project={doc()} />)
    expect(await screen.findByRole("link", { name: "A" })).toHaveAttribute("href", `/p/doc/records/${ID}`)
    expect(screen.getByText("1 needs attention")).toHaveAttribute("data-variant", "destructive")
    expect(screen.getByText("1 note")).toHaveAttribute("data-variant", "secondary")
  })

  it.each([
    ["Needing attention", "violation"],
    ["Only notes", "warning"],
  ])("filters by level: %s", async (option, level) => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record({ issues: ISSUES })] } } as never)
    renderWithProviders(<RecordList project={doc()} />)
    await screen.findByRole("link", { name: "A" })
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Show" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: option }))
    await waitFor(() =>
      expect(vi.mocked(listRecords).mock.calls.at(-1)![0]).toMatchObject({ query: { issues: level } })
    )
  })

  it("no new record without a form; owners can choose it right there", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 0, items: [] } } as never)
    renderWithProviders(<RecordList project={doc({ role: "owner", pinned_profile: null })} />)
    expect(await screen.findByText("Choose the form first: records are filled in with it.")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /^New / })).toBeNull()
    expect(screen.getByRole("button", { name: "Choose form" })).toBeInTheDocument()
  })

  it("has one main action and names the next step when empty", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 0, items: [] } } as never)
    renderWithProviders(<RecordList project={doc()} />)
    expect(await screen.findByText(/No records yet\. Start with the “New …” button/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "New Document" })).toHaveAttribute(
      "href",
      `/p/doc/records/new?class=${encodeURIComponent(DOC)}`
    )
    expect(screen.queryByRole("button", { name: "Download all" })).toBeNull()
  })

  it("puts the switch and the actions on the tab row in both views, the filters stay above the table (WP-237)", async () => {
    vi.mocked(getProject).mockResolvedValue({ data: doc() } as never)
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record()] } } as never)
    renderWithProviders(
      <Routes>
        <Route path="/p/:slug" element={<ProjectLayout />}>
          <Route path="records" element={<RecordList project={doc()} />} />
        </Route>
      </Routes>,
      { route: "/p/doc/records" }
    )
    const row = (await screen.findByRole("navigation", { name: "Project sections" })).parentElement!
    const onRow = async () => {
      expect(await within(row).findByRole("button", { name: "Download all" })).toBeInTheDocument()
      expect(within(row).getByRole("link", { name: "New Document" })).toBeInTheDocument()
    }
    await onRow()
    expect(within(row).queryByRole("combobox", { name: "Show" })).toBeNull()
    expect(screen.getByRole("combobox", { name: "Show" })).toBeInTheDocument()
    await userEvent.click(within(row).getByRole("button", { name: "Graph" }))
    await onRow()
    expect(within(row).getByRole("button", { name: "Graph" })).toHaveAttribute("aria-pressed", "true")
  })
})

const SAME_AS_GROUP = {
  property: "http://www.w3.org/2002/07/owl#sameAs",
  inverse: false,
  name: "sameAs",
  label: null,
  total: 1,
  entries: [{ project_title: { en: "B" }, slug: "b", local_id: "vase/7", label: "Vase of B", kind: "record" }],
}

describe("RecordEditor", () => {
  it("shows no web addresses or SHACL words in the default view (ADR-0023)", async () => {
    vi.mocked(getRecord).mockResolvedValue({
      data: record({ data: { name: "A", sameAs: [{ ref: "doc/other" }] } }),
    } as never)
    vi.mocked(recordConnections).mockResolvedValue({ data: { groups: [SAME_AS_GROUP] } } as never)
    const { container } = renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    await screen.findByRole("button", { name: "Check this record" })
    await screen.findByRole("heading", { name: "Connections" })
    expect(screen.getByRole("heading", { name: "The same thing elsewhere" })).toBeInTheDocument()
    expect(container).not.toHaveTextContent(/https?:|SHACL|Turtle|JSON-LD|\bURI\b|\b[a-z]+:[A-Z]\w+/)
  })

  it("saves a new empty record (warnings only)", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ data: {}, label: null }) } as never)
    renderWithProviders(<RecordEditor project={doc()} cls={DOC} />)
    fireEvent.click(await screen.findByRole("button", { name: "Save" }))
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0]).toMatchObject({
      path: { slug: "doc" },
      body: { data: {}, class: DOC },
    })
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
      .mockRejectedValueOnce({
        detail: "This record was changed by someone else.",
        current: { data: { name: "A", note: "theirs" }, updated_at: "t2" },
      })
      .mockResolvedValueOnce({ data: record({ data: { name: "B", note: "theirs" }, updated_at: "t3" }) } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "B" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText(/Their changes were merged with yours/)).toBeInTheDocument()
    expect(screen.getByLabelText("Note")).toHaveValue("theirs")
    expect(screen.getByLabelText("Name")).toHaveValue("B")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateRecord).toHaveBeenCalledTimes(2))
    expect(vi.mocked(updateRecord).mock.calls[1][0]).toMatchObject({
      body: { data: { name: "B", note: "theirs" }, updated_at: "t2" },
    })
  })

  it("asks which value to keep when both changed the same field", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(updateRecord).mockRejectedValueOnce({
      detail: "changed",
      current: { data: { name: "C" }, updated_at: "t2" },
    })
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

  it("viewers see the same-as links and the connections read-only (WP-162)", async () => {
    vi.mocked(getRecord).mockResolvedValue({
      data: record({ data: { name: "A", seeAlso: [{ uri: "https://example.org/x" }] } }),
    } as never)
    vi.mocked(recordConnections).mockResolvedValue({ data: { groups: [SAME_AS_GROUP] } } as never)
    renderWithProviders(<RecordEditor project={doc({ role: "viewer" })} recordId={ID} />)
    const connections = await screen.findByRole("region", { name: "Connections" })
    expect(within(connections).getByRole("link", { name: "Vase of B" })).toHaveAttribute("href", "/p/b/records/vase/7")
    expect(vi.mocked(recordConnections).mock.calls[0][0]).toMatchObject({ path: { slug: "doc", record_id: ID } })
    const sameAs = screen.getByRole("region", { name: "The same thing elsewhere" })
    expect(within(sameAs).getByRole("link", { name: "https://example.org/x" })).toBeInTheDocument()
    expect(within(sameAs).queryByRole("textbox")).toBeNull()
    expect(within(sameAs).queryByRole("button")).toBeNull()
  })

  it("saves the same-as links with the record; both sides changed them: the dialog names the list (WP-162)", async () => {
    const mine = { uri: "https://example.org/mine" }
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(updateRecord)
      .mockRejectedValueOnce({
        detail: "changed",
        current: { data: { name: "A", sameAs: [{ uri: "https://example.org/theirs" }] }, updated_at: "t2" },
      })
      .mockResolvedValueOnce({ data: record({ data: { name: "A", sameAs: [mine] }, updated_at: "t3" }) } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    const sameAs = await screen.findByRole("region", { name: "The same thing elsewhere" })
    fireEvent.click(within(sameAs).getAllByRole("button", { name: "Enter a web address" })[0])
    fireEvent.change(within(sameAs).getByRole("textbox", { name: "The same thing" }), { target: { value: mine.uri } })
    fireEvent.click(within(sameAs).getByRole("button", { name: "Use this address" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateRecord).toHaveBeenCalledTimes(1))
    expect(vi.mocked(updateRecord).mock.calls[0][0]).toMatchObject({ body: { data: { name: "A", sameAs: [mine] } } })
    const dialog = await screen.findByRole("dialog", { name: "Conflicting changes" })
    expect(within(dialog).getByRole("group", { name: "The same thing" })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateRecord).toHaveBeenCalledTimes(2))
    expect(vi.mocked(updateRecord).mock.calls[1][0]).toMatchObject({
      body: { data: { name: "A", sameAs: [mine] }, updated_at: "t2" },
    })
  })
})

describe("PinnedProfile", () => {
  const REPORT = {
    total: 2,
    fitting: 1,
    not_fitting_total: 1,
    new_required: [{ label: { en: "Date" }, records: 1 }],
    not_fitting: [{ id: ID, label: "A", fields: [{ en: "Name" }], errors: ["/name: additional property"] }],
  }

  async function chooseVersion() {
    vi.mocked(listProjects).mockResolvedValue({
      data: [projectFixture({ slug: "kur-standard", kind: "profile", title: { en: "KuR profile" } })],
    } as never)
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "0.2", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    renderWithProviders(<PinnedProfile project={doc({ role: "owner", pinned_profile: null })} />)
    fireEvent.click(screen.getByRole("button", { name: "Choose form" }))
    const dialog = screen.getByRole("dialog", { name: "Choose the form version" })
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Form" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: "KuR profile" }))
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Version" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: "0.2" }))
    fireEvent.click(screen.getByRole("button", { name: "Check records" }))
    await waitFor(() => expect(pinProfile).toHaveBeenCalled())
    expect(vi.mocked(pinProfile).mock.calls[0][0]).toMatchObject({
      path: { slug: "doc" },
      body: { profile: "kur-standard", version: "0.2", dry_run: true },
    })
    return dialog
  }

  it("the check lists records that do not fit by field label, in plain words; switching stays disabled", async () => {
    vi.mocked(pinProfile).mockResolvedValue({
      data: { project: "kur-standard", version: "0.2", report: REPORT },
    } as never)
    const dialog = await chooseVersion()
    const report = await within(dialog).findByRole("region", { name: "Check result" })
    expect(report).toHaveTextContent("1 of 2 records fit this version.")
    expect(report).toHaveTextContent("A: Name")
    expect(report).toHaveTextContent("Date: 1 record will be marked as incomplete")
    expect(report).not.toHaveTextContent(/additional property|pin|profile|release|slug|https?:/i)
    expect(within(dialog).getByRole("button", { name: "Use this version" })).toBeDisabled()
  })

  it("when every record fits, the second step switches the version", async () => {
    vi.mocked(pinProfile).mockResolvedValue({
      data: {
        project: "kur-standard",
        version: "0.2",
        report: { ...REPORT, fitting: 2, not_fitting_total: 0, not_fitting: [] },
      },
    } as never)
    const dialog = await chooseVersion()
    const use = await within(dialog).findByRole("button", { name: "Use this version" })
    expect(use).toBeEnabled()
    fireEvent.click(use)
    await waitFor(() => expect(pinProfile).toHaveBeenCalledTimes(2))
    expect(vi.mocked(pinProfile).mock.calls[1][0].body).toEqual({ profile: "kur-standard", version: "0.2" })
  })

  it("non-owners see the pinned profile only", () => {
    renderWithProviders(<PinnedProfile project={doc()} />)
    expect(screen.getByText("KuR profile")).toBeInTheDocument()
    expect(screen.getByText(", version 0.2", { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /form/i })).toBeNull()
  })
})

describe("Downloads and completeness check (WP-025, WP-071)", () => {
  it("record page: downloads in the menu; the check shows field labels and severity in words, SHACL details closed", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(recordShacl).mockResolvedValue({
      data: {
        conforms: false,
        results: [
          {
            record: ID,
            pointer: "/P70_documents@Part",
            severity: "violation",
            message: "Less than 1 values",
            path: "http://x/P70",
            focus: null,
          },
        ],
      },
    } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />)
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }))
    expect(screen.getByRole("menuitem", { name: "as linked data (Turtle)" })).toHaveAttribute(
      "href",
      `/api/projects/doc/records/${ID}/rdf?format=ttl`
    )
    expect(screen.getByRole("menuitem", { name: "as linked data (JSON-LD)" })).toHaveAttribute(
      "href",
      `/api/projects/doc/records/${ID}/rdf?format=jsonld`
    )
    expect(screen.getByRole("menuitem", { name: "Delete record…" })).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    expect(recordShacl).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Check this record" }))
    const check = await screen.findByRole("region", { name: "Completeness check" })
    expect(await within(check).findByText("1 result")).toBeInTheDocument()
    expect(within(check).getByRole("button", { name: "Part" })).toBeInTheDocument()
    expect(within(check).getByText("Needs attention")).toHaveClass("text-destructive")
    expect(check).not.toHaveTextContent(/SHACL|Violation|Less than|https?:|P70/)
  })

  it("record list: download all in a menu; the check groups results by record label", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record()] } } as never)
    vi.mocked(recordsShacl).mockResolvedValue({
      data: {
        conforms: false,
        results: [
          {
            record: ID,
            pointer: "/P70_documents@Part",
            severity: "warning",
            message: "x",
            path: "http://x/P70",
            focus: null,
          },
        ],
      },
    } as never)
    renderWithProviders(<RecordList project={doc()} />)
    await userEvent.click(await screen.findByRole("button", { name: "Download all" }))
    expect(screen.getByRole("menuitem", { name: "as linked data (Turtle)" })).toHaveAttribute(
      "href",
      "/api/projects/doc/rdf?format=ttl"
    )
    await userEvent.keyboard("{Escape}")
    fireEvent.click(screen.getByRole("button", { name: "Check all records" }))
    const check = await screen.findByRole("region", { name: "Completeness check" })
    expect(await within(check).findByRole("link", { name: "A" })).toHaveAttribute("href", `/p/doc/records/${ID}`)
    expect(within(check).getByText("Note")).toHaveClass("text-muted-foreground")
  })

  it("a conforming project says so in plain words", async () => {
    vi.mocked(listRecords).mockResolvedValue({ data: { count: 1, items: [record()] } } as never)
    vi.mocked(recordsShacl).mockResolvedValue({ data: { conforms: true, results: [] } } as never)
    renderWithProviders(<RecordList project={doc()} />)
    fireEvent.click(await screen.findByRole("button", { name: "Check all records" }))
    expect(await screen.findByText("Everything the form asks for is filled in.")).toBeInTheDocument()
  })

  it("documentation versions offer linked data next to JSON in one menu", async () => {
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "1", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    renderWithProviders(<ReleaseList slug="doc" kind="documentation" />)
    await userEvent.click(await screen.findByRole("button", { name: "Download" }))
    expect(screen.getByRole("menuitem", { name: "as linked data (Turtle)" })).toHaveAttribute(
      "href",
      "/api/projects/doc/releases/1/rdf?format=ttl"
    )
    expect(screen.getByRole("menuitem", { name: "as JSON" })).toHaveAttribute("href", "/api/projects/doc/releases/1")
  })
})

describe("Unsaved changes (WP-024 follow-up)", () => {
  const url = `/p/doc/records/${ID}`
  const draftKey = `conserfairy.record-draft.doc.${ID}`

  it("asks before leaving, also on browser back; staying keeps the input", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    const { router } = renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, {
      route: url,
      history: ["/p/doc/records"],
    })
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
    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(draftKey) ?? "null")?.data).toEqual({ name: "draft text" })
    )
    first.unmount()
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, { route: url })
    expect(await screen.findByText(/Unsaved changes from .* were found in this browser/)).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toHaveValue("A")
    fireEvent.click(screen.getByRole("button", { name: "Restore" }))
    expect(screen.getByLabelText("Name")).toHaveValue("draft text")
  })

  it("saving removes the draft", async () => {
    window.localStorage.setItem(
      draftKey,
      JSON.stringify({ data: { name: "old draft" }, savedAt: "2026-11-10T09:00:00Z" })
    )
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    vi.mocked(updateRecord).mockResolvedValue({
      data: record({ data: { name: "old draft" }, updated_at: "t2" }),
    } as never)
    renderWithProviders(<RecordEditor project={doc()} recordId={ID} />, { route: url })
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(window.localStorage.getItem(draftKey)).toBeNull())
  })
})
