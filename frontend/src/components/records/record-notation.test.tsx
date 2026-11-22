/** WP-186: records live at their notation, fixed when first saved (ADR-0031); deprecated records point to their successor. */
import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Route, Routes } from "react-router-dom"
import {
  createRecord,
  getRecord,
  listRecords,
  listSources,
  recordConnections,
  recordSchema,
  updateRecord,
} from "@/api/app/sdk.gen"
import type { RecordOut } from "@/api/app/types.gen"
import { RecordList } from "@/components/records/record-list"
import { RecordPage } from "@/pages/RecordPage"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const ID = "K7P2QX"
const NEXT = "M3R8TW"
const DOC = "https://example.org/onto/Doc"
const PINNED = {
  project: "kur-standard",
  version: "0.2",
  title: { en: "KuR profile" },
  class_forms: [{ uri: DOC, label: { en: "Document" } }],
}
const doc = () => projectFixture({ slug: "doc", kind: "documentation", role: "editor", pinned_profile: PINNED })
const T1 = "2026-11-10T10:00:00.000Z"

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

vi.mock("@/hooks/use-project-context", () => ({ useProjectContext: () => doc() }))

/** The app's record routes (`App.tsx`) around the page. */
function open(path: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/p/:slug/records/new" element={<RecordPage isNew />} />
      <Route path="/p/:slug/records/:recordId" element={<RecordPage />} />
    </Routes>,
    { route: path }
  )
}

async function rename(to: string) {
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: to } })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(recordConnections).mockResolvedValue({ data: { groups: [] } } as never)
  vi.mocked(getRecord).mockImplementation(
    async (options) =>
      ({
        data: options.path.record_id === NEXT ? record({ id: NEXT, data: { name: "B" }, label: "B" }) : record(),
      }) as never
  )
})

describe("record notations (WP-186)", () => {
  it("reads the notation from the path", async () => {
    open(`/p/doc/records/${ID}`)
    expect(await screen.findByLabelText("Name")).toHaveValue("A")
    expect(vi.mocked(getRecord).mock.calls[0][0].path).toEqual({ slug: "doc", record_id: ID })
  })

  it("a new record opens at its notation once saved", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ id: NEXT, data: { name: "B" } }) } as never)
    const { router } = open("/p/doc/records/new")
    await rename("B")
    await waitFor(() => expect(router.state.location.pathname).toBe(`/p/doc/records/${NEXT}`))
    expect(router.state.historyAction).toBe("REPLACE")
    expect(window.localStorage.length).toBe(0)
  })

  it("a changed name keeps the record where it is, published or not", async () => {
    vi.mocked(updateRecord).mockResolvedValue({ data: record({ data: { name: "B" }, label: "B" }) } as never)
    const { router } = open(`/p/doc/records/${ID}`)
    await rename("B")
    expect(await screen.findByText("Saved.")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/p/doc/records/${ID}`)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("a replaced record is read-only and links to the record that replaces it", async () => {
    vi.mocked(getRecord).mockImplementation(
      async (options) =>
        ({
          data:
            options.path.record_id === NEXT
              ? record({ id: NEXT, label: "Corrected" })
              : record({ status: "deprecated", replaced_by: { ref: NEXT } }),
        }) as never
    )
    const { container } = open(`/p/doc/records/${ID}`)
    expect(await screen.findByRole("link", { name: "Corrected" })).toHaveAttribute("href", `/p/doc/records/${NEXT}`)
    expect(screen.getByText("Replaced by")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
    expect(screen.getByLabelText("Name")).toHaveAttribute("readonly")
    expect(container).not.toHaveTextContent(/https?:|\bURI\b|deprecated/)
  })
})

describe("the code of a new record (WP-188, ADR-0031 § 1)", () => {
  const code = () => screen.getByRole("textbox", { name: "Code" })
  const openDetails = async () => fireEvent.click(await screen.findByRole("button", { name: "Technical details" }))

  it("is under the closed technical details; the default view has no technical text", async () => {
    const { container } = open("/p/doc/records/new")
    await screen.findByLabelText("Name")
    expect(screen.queryByRole("textbox", { name: "Code" })).toBeNull()
    expect(container).not.toHaveTextContent(/https?:|\bURI\b|notation|SHACL/)
  })

  it("a typed code is sent and the record opens at it", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ id: NEXT }) } as never)
    const { router } = open("/p/doc/records/new")
    await openDetails()
    fireEvent.change(code(), { target: { value: ` ${NEXT} ` } })
    await rename("B")
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0].body).toMatchObject({ notation: NEXT })
    await waitFor(() => expect(router.state.location.pathname).toBe(`/p/doc/records/${NEXT}`))
  })

  it("an empty code asks for a generated one", async () => {
    vi.mocked(createRecord).mockResolvedValue({ data: record({ id: NEXT }) } as never)
    open("/p/doc/records/new")
    await rename("B")
    await waitFor(() => expect(createRecord).toHaveBeenCalled())
    expect(vi.mocked(createRecord).mock.calls[0][0].body).toMatchObject({ notation: null })
  })

  it("a taken code is refused next to the input, with the details open and the form kept", async () => {
    vi.mocked(createRecord).mockRejectedValue({
      detail: "A resource 'M3R8TW' already exists in this project.",
      code: "resource.exists",
      params: { id: NEXT },
    })
    const { router } = open("/p/doc/records/new")
    await openDetails()
    fireEvent.change(code(), { target: { value: NEXT } })
    await rename("B")
    await waitFor(() => expect(code()).toHaveAccessibleDescription(/already used in this project/))
    expect(code()).toHaveAttribute("aria-invalid", "true")
    expect(code()).toHaveValue(NEXT)
    expect(screen.queryByRole("alert")).toBeNull()
    expect(router.state.location.pathname).toBe("/p/doc/records/new")
  })

  it("an invalid code names the rule next to the input", async () => {
    vi.mocked(createRecord).mockRejectedValue({
      detail: "Invalid notation.",
      code: "resource.notation_invalid",
      items: [
        {
          text: "notation: 'x' must be 6 characters",
          code: "resource.notation_rule",
          params: { notation: "x", length: 6, alphabet: "ABC" },
        },
      ],
    })
    open("/p/doc/records/new")
    await openDetails()
    fireEvent.change(code(), { target: { value: "x" } })
    await rename("B")
    await waitFor(() => expect(code()).toHaveAccessibleDescription(/must have 6 characters/))
  })

  it("an existing record has no code input: its code is fixed", async () => {
    open(`/p/doc/records/${ID}`)
    await screen.findByLabelText("Name")
    expect(screen.queryByRole("textbox", { name: "Code" })).toBeNull()
  })
})

describe("record list shows replaced records on request (WP-163)", () => {
  it("asks for active records by default and for all once the box is ticked", async () => {
    vi.mocked(listRecords).mockImplementation(
      async (options) =>
        ({
          data:
            options.query?.status === "all"
              ? { count: 1, items: [record({ status: "deprecated", replaced_by: { ref: NEXT } })] }
              : { count: 0, items: [] },
        }) as never
    )
    renderWithProviders(<RecordList project={doc()} />)
    await screen.findByText(/No records yet/)
    expect(vi.mocked(listRecords).mock.calls[0][0].query).not.toHaveProperty("status", "all")
    fireEvent.click(screen.getByRole("checkbox", { name: "Show replaced records" }))
    expect(await screen.findByRole("link", { name: "A" })).toBeInTheDocument()
    expect(screen.getByText("Replaced")).toBeInTheDocument()
  })
})
