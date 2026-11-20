/** WP-163: a record follows its address, a published one asks before it is replaced, replaced records point to their successor. */
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  getRecord,
  listRecords,
  listSources,
  recordConnections,
  recordSchema,
  replaceRecord,
  updateRecord,
} from "@/api/app/sdk.gen"
import type { RecordOut } from "@/api/app/types.gen"
import { RecordEditor } from "@/components/records/record-editor"
import { RecordList } from "@/components/records/record-list"
import { keepIdentifier, normaliseId } from "@/lib/record-address"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const ID = "doc/A"
const DOC = "https://example.org/onto/Doc"
const PINNED = {
  project: "kur-standard",
  version: "0.2",
  title: { en: "KuR profile" },
  class_forms: [{ uri: DOC, word: "doc", label: { en: "Document" } }],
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

function open(id = ID) {
  return renderWithProviders(<RecordEditor project={doc()} recordId={id} />, { route: `/p/doc/records/${id}` })
}

async function rename(to: string) {
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: to } })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
}

const REFUSED = {
  detail: "The record is part of a published version.",
  code: "record.address_released",
  params: { address: ID, wanted: "doc/B" },
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(recordConnections).mockResolvedValue({ data: { groups: [] } } as never)
  vi.mocked(getRecord).mockImplementation(
    async (options) =>
      ({
        data: options.path.record_id === "doc/B" ? record({ id: "doc/B", data: { name: "B" }, label: "B" }) : record(),
      }) as never
  )
})

describe("record addresses (WP-163)", () => {
  it("an unpublished record shows at its new address after the identifier changed", async () => {
    vi.mocked(updateRecord).mockResolvedValue({ data: record({ id: "doc/B", data: { name: "B" } }) } as never)
    const { router } = open()
    await rename("B")
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/doc/records/doc/B"))
    expect(router.state.historyAction).toBe("REPLACE")
    expect(window.localStorage.length).toBe(0)
  })

  it("a published record asks; a corrected record replaces it and opens", async () => {
    vi.mocked(updateRecord).mockRejectedValueOnce(REFUSED)
    vi.mocked(replaceRecord).mockResolvedValue({ data: record({ id: "doc/B", data: { name: "B" } }) } as never)
    const { router, container } = open()
    await rename("B")
    const dialog = await screen.findByRole("dialog", { name: "This record is published; its address cannot change" })
    expect(container.ownerDocument.body).not.toHaveTextContent(/doc\/B|https?:/)
    fireEvent.click(within(dialog).getByRole("button", { name: "Create a corrected record" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/doc/records/doc/B"))
    expect(vi.mocked(replaceRecord).mock.calls[0][0]).toMatchObject({
      path: { slug: "doc", record_id: ID },
      body: { data: { name: "B" }, updated_at: T1 },
    })
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("keeping the old address puts the identifier back and leaves the record where it is", async () => {
    vi.mocked(updateRecord).mockRejectedValueOnce(REFUSED)
    const { router } = open()
    await rename("B")
    fireEvent.click(await screen.findByRole("button", { name: "Keep the old address" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByLabelText("Name")).toHaveValue("A")
    expect(router.state.location.pathname).toBe(`/p/doc/records/${ID}`)
    expect(replaceRecord).not.toHaveBeenCalled()
  })

  it("a replaced record is read-only and links to the record that replaces it", async () => {
    vi.mocked(getRecord).mockImplementation(
      async (options) =>
        ({
          data:
            options.path.record_id === "doc/B"
              ? record({ id: "doc/B", label: "Corrected" })
              : record({ status: "deprecated", replaced_by: { ref: "doc/B" } }),
        }) as never
    )
    const { container } = open()
    expect(await screen.findByRole("link", { name: "Corrected" })).toHaveAttribute("href", "/p/doc/records/doc/B")
    expect(screen.getByText("Replaced by")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
    expect(screen.getByLabelText("Name")).toHaveAttribute("readonly")
    expect(container).not.toHaveTextContent(/https?:|\bURI\b|deprecated/)
  })
})

describe("record list shows replaced records on request (WP-163)", () => {
  it("asks for active records by default and for all once the box is ticked", async () => {
    vi.mocked(listRecords).mockImplementation(
      async (options) =>
        ({
          data:
            options.query?.status === "all"
              ? { count: 1, items: [record({ status: "deprecated", replaced_by: { ref: "doc/B" } })] }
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

describe("keepIdentifier", () => {
  it("puts back only the changed value that gives the wanted address, also inside a part", () => {
    const saved = { name: "A", note: "x", part: { id: { "@value": "INV 1" } } }
    const data = { name: "A", note: "y", part: { id: { "@value": "INV 2" } } }
    expect(keepIdentifier(data, saved, "doc/INV-2")).toEqual({ ...data, part: { id: { "@value": "INV 1" } } })
  })

  it("normalises like the server", () => {
    expect(normaliseId(" a/b..c ")).toBe("a-b.c")
    expect(normaliseId("--")).toBeNull()
    expect(normaliseId(true)).toBeNull()
    expect(normaliseId(42)).toBe("42")
  })
})
