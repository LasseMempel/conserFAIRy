import { useState } from "react"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { App } from "@/App"
import {
  createRecord,
  getProject,
  getRecord,
  listRecords,
  listSources,
  recordSchema,
  searchRecords,
} from "@/api/app/sdk.gen"
import type { RecordOut } from "@/api/app/types.gen"
import { RecordForm } from "@/components/record-form/record-form"
import type { Json, RootUi, Schema } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import { RecordList } from "@/components/records/record-list"
import { useSession } from "@/hooks/use-session"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn(), useLogout: () => ({ logout: vi.fn() }) }))
vi.mock("@/api/app/sdk.gen")

/** WP-135: record pages per class form, "New …" per class form, the class column and the *pick existing* search. */
const OBJ = "https://example.org/onto/Obj"
const INT = "https://example.org/onto/Intervention"
const PINNED = {
  project: "forms",
  version: "1",
  title: { en: "Forms" },
  class_forms: [
    { uri: OBJ, label: { en: "Object", de: "Objekt" } },
    { uri: INT, label: { en: "Intervention", de: "Maßnahme" } },
  ],
}
const project = projectFixture({
  slug: "x",
  kind: "documentation",
  origin: "new",
  role: "editor",
  pinned_profile: PINNED,
})
const NEW_INT = `/p/x/records/new?class=${encodeURIComponent(INT)}`
const TECHNICAL = /https?:|SHACL|Turtle|JSON-LD|\bURI\b|\b[a-z]+:[A-Z]\w+|\b[EP]\d+\b/

function record(patch: Partial<RecordOut> = {}): RecordOut {
  return {
    id: "GH2345",
    type: OBJ,
    data: { name: "Vase" },
    issues: [],
    label: "Vase",
    status: "active",
    created_by: "Jane",
    created_at: "2026-11-10T10:00:00.000Z",
    updated_at: "2026-11-10T10:00:00.000Z",
    ...patch,
  }
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(getProject).mockResolvedValue({ data: project, response: { status: 200 } } as never)
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(listRecords).mockResolvedValue({ data: { count: 0, items: [] } } as never)
})

const schemaClasses = () => new Set(vi.mocked(recordSchema).mock.calls.map((call) => call[0].query?.class))

describe("record pages", () => {
  it("opens a record at its notation and loads the form of its class", async () => {
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    const { container } = renderWithProviders(<App />, { route: "/p/x/records/GH2345" })
    expect(await screen.findByLabelText("Name")).toHaveValue("Vase")
    expect(vi.mocked(getRecord).mock.calls[0][0]).toMatchObject({ path: { slug: "x", record_id: "GH2345" } })
    expect(schemaClasses()).toEqual(new Set([OBJ]))
    expect(container).not.toHaveTextContent(TECHNICAL)
  })

  it("starts a new record with the chosen class form and keeps its draft apart", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ id: "JK2345", type: INT }) } as never)
    renderWithProviders(<App />, { route: NEW_INT })
    expect(await screen.findByRole("heading", { name: "New Intervention" })).toBeInTheDocument()
    expect(schemaClasses()).toEqual(new Set([INT]))
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Cleaning" } })
    await waitFor(() => expect(window.localStorage.getItem(`conserfairy.record-draft.x.new:${INT}`)).not.toBeNull())
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0]).toMatchObject({ body: { data: { name: "Cleaning" }, class: INT } })
  })

  it("lists the pages at records/new without a class instead of a form (WP-172 D1; the catch-all never reads as an address)", async () => {
    const { container } = renderWithProviders(<App />, { route: "/p/x/records/new" })
    const pages = await screen.findByRole("navigation", { name: "New record" })
    const links = within(pages)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")])
    expect(links).toEqual([
      ["New Object", `/p/x/records/new?class=${encodeURIComponent(OBJ)}`],
      ["New Intervention", NEW_INT],
    ])
    expect(getRecord).not.toHaveBeenCalled()
    expect(recordSchema).not.toHaveBeenCalled()
    expect(container).not.toHaveTextContent(TECHNICAL)
  })

  it("names a class the form does not have instead of opening an empty form; the class is never shown", async () => {
    const other = "https://example.org/onto/Nothing"
    const { container } = renderWithProviders(<App />, { route: `/p/x/records/new?class=${encodeURIComponent(other)}` })
    expect(await screen.findByText(/The form has no page for this kind of record/)).toBeInTheDocument()
    expect(recordSchema).not.toHaveBeenCalled()
    expect(container).not.toHaveTextContent("Nothing")
  })

  it("an old address with a word is no page (ADR-0031 § 3)", async () => {
    renderWithProviders(<App />, { route: "/p/x/records/new/intervention" })
    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument()
    expect(getRecord).not.toHaveBeenCalled()
  })
})

describe("records page", () => {
  it("offers one main button that lists every page, and shows each record's kind (WP-172 D1)", async () => {
    vi.mocked(listRecords).mockResolvedValue({
      data: { count: 2, items: [record(), record({ id: "LM2345", type: INT, label: "Cleaning" })] },
    } as never)
    const { container } = renderWithProviders(<RecordList project={project} />)
    const row = (await screen.findByRole("link", { name: "Cleaning" })).closest("tr")!
    expect(within(row).getByText("Intervention")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /^New / })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "New record" }))
    expect(screen.getByRole("menuitem", { name: "New Intervention" })).toHaveAttribute("href", NEW_INT)
    expect(container).not.toHaveTextContent(TECHNICAL)
  })

  it("lists every page in page order in the menu, a class without label by its local name", async () => {
    const forms = [...PINNED.class_forms, { uri: OBJ + "Part", label: {} }]
    const many = { ...project, pinned_profile: { ...PINNED, class_forms: forms } }
    renderWithProviders(<RecordList project={many} />)
    await userEvent.click(await screen.findByRole("button", { name: "New record" }))
    const items = screen.getAllByRole("menuitem").map((item) => [item.textContent, item.getAttribute("href")])
    expect(items).toEqual([
      ["New Object", `/p/x/records/new?class=${encodeURIComponent(OBJ)}`],
      ["New Intervention", NEW_INT],
      ["New ObjPart", `/p/x/records/new?class=${encodeURIComponent(OBJ + "Part")}`],
    ])
  })

  it("opens the form of the only page directly when the form has one page", async () => {
    const one = { ...project, pinned_profile: { ...PINNED, class_forms: [PINNED.class_forms[1]] } }
    renderWithProviders(<RecordList project={one} />)
    expect(await screen.findByRole("link", { name: "New Intervention" })).toHaveAttribute("href", NEW_INT)
    expect(screen.queryByRole("button", { name: "New record" })).toBeNull()
  })
})

function Form() {
  const [raw, setRaw] = useState<Json>({})
  const findings = useRecordFindings(
    fixture.structure as unknown as Schema,
    fixture.conformance as unknown as Schema,
    raw
  )
  return (
    <>
      <RecordForm
        slug="x"
        structure={fixture.structure as unknown as Schema}
        ui={fixture.ui as unknown as RootUi}
        data={raw}
        onChange={setRaw}
        errors={findings.errors}
        missing={new Set()}
      />
      <output data-testid="data">{JSON.stringify(raw)}</output>
    </>
  )
}

/** The *pick existing* field to objects (`P70_documents@Obj` in the fixture), with all fields shown. */
async function picker() {
  const view = renderWithProviders(<Form />)
  await userEvent.click(screen.getByRole("checkbox", { name: "Optional" }))
  const field = document.querySelector(`[data-pointer="/P70_documents@Obj"]`) as HTMLElement
  return { ...view, field }
}
const saved = () => JSON.parse(screen.getByTestId("data").textContent!)

const OWN_HIT = {
  data: [
    {
      group: "project",
      hits: [
        {
          uri: "https://example.org/kur/GH2345",
          label: "Vase",
          project_title: { en: "X" },
          class_label: { en: "Object" },
        },
      ],
    },
  ],
}

describe("pick existing", () => {
  it("searches the project's records of the class by name and picks one", async () => {
    vi.mocked(searchRecords).mockResolvedValue(OWN_HIT as never)
    vi.mocked(getRecord).mockResolvedValue({ data: record() } as never)
    const { field, container } = await picker()
    fireEvent.change(within(field).getByLabelText("Object"), { target: { value: "Va" } })
    await waitFor(() =>
      expect(vi.mocked(searchRecords).mock.calls.at(-1)![0]).toMatchObject({
        query: { class: OBJ, q: "Va", slug: "x" },
      })
    )
    await userEvent.click(await within(field).findByRole("button", { name: "Vase" }))
    expect(saved()).toMatchObject({ "P70_documents@Obj": { ref: "GH2345" } })
    expect(await within(field).findByText("Vase")).toBeInTheDocument()
    expect(within(field).getByRole("button", { name: "Change" })).toBeInTheDocument()
    expect(container).not.toHaveTextContent(TECHNICAL)
  })

  it("names a picked record that cannot be loaded by its address and lets the user change it", async () => {
    vi.mocked(searchRecords).mockResolvedValue(OWN_HIT as never)
    vi.mocked(getRecord).mockRejectedValue(new Error("gone"))
    const { field } = await picker()
    fireEvent.change(within(field).getByLabelText("Object"), { target: { value: "Va" } })
    await userEvent.click(await within(field).findByRole("button", { name: "Vase" }))
    expect(await within(field).findByText("GH2345")).toBeInTheDocument()
    await userEvent.click(within(field).getByRole("button", { name: "Change" }))
    expect(saved()).toEqual({})
  })

  it("creates a record of the target class in a dialog and picks it", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ id: "NP2345", label: "Jug" }) } as never)
    vi.mocked(getRecord).mockResolvedValue({ data: record({ id: "NP2345", label: "Jug" }) } as never)
    const { field } = await picker()
    await userEvent.click(await within(field).findByRole("button", { name: "New Object" }))
    const dialog = await screen.findByRole("dialog", { name: "New Object" })
    fireEvent.change(await within(dialog).findByLabelText("Name"), { target: { value: "Jug" } })
    await userEvent.click(within(dialog).getByRole("button", { name: "Save and pick" }))
    await waitFor(() => expect(saved()).toMatchObject({ "P70_documents@Obj": { ref: "NP2345" } }))
    expect(vi.mocked(createRecord).mock.calls[0][0]).toMatchObject({ body: { data: { name: "Jug" }, class: OBJ } })
    expect(vi.mocked(recordSchema).mock.calls.every((call) => call[0].query?.class === OBJ)).toBe(true)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("keeps entering an own ID", async () => {
    const { field } = await picker()
    await userEvent.click(within(field).getByRole("button", { name: "Own ID (e.g. inventory number)" }))
    fireEvent.change(within(field).getByLabelText("Object"), { target: { value: "X1" } })
    expect(saved()).toMatchObject({ "P70_documents@Obj": { identifier: "X1" } })
  })
})
