import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { importEdition, listReleases } from "@/api/app/sdk.gen"
import { EditionDialog } from "@/components/imports/edition-dialog"
import { ReleaseList } from "@/components/project/release-list"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const C = "https://example.org/voc/"
const part = (total: number, names: string[] = []) => ({
  total,
  samples: names.map((n) => ({ id: C + n, label: { en: n } })),
})
const REPORT = {
  mode: "frozen",
  license: { found: "https://creativecommons.org/licenses/by/4.0/" },
  edition: {
    version: "2",
    added: part(1, ["Dust"]),
    changed: part(3),
    reactivated: part(0),
    removed: part(1, ["Rust"]),
    unchanged: 10,
  },
}

async function checkFile() {
  vi.mocked(importEdition).mockResolvedValue({ data: { report: REPORT } } as never)
  renderWithProviders(<EditionDialog slug="voc" kind="vocabulary" />)
  fireEvent.click(screen.getByRole("button", { name: "Upload newer edition" }))
  const dialog = screen.getByRole("dialog", { name: "Upload a newer edition" })
  const file = new File(["x"], "voc.ttl", { type: "text/turtle" })
  fireEvent.change(within(dialog).getByLabelText("File"), { target: { files: [file] } })
  fireEvent.click(within(dialog).getByRole("button", { name: "Check file" }))
  await waitFor(() => expect(importEdition).toHaveBeenCalled())
  expect(vi.mocked(importEdition).mock.calls[0][0]).toMatchObject({
    path: { slug: "voc" },
    body: { file, dry_run: true },
  })
  return dialog
}

describe("EditionDialog", () => {
  it("summarises the check in plain words and prefills the version", async () => {
    const dialog = await checkFile()
    const report = await within(dialog).findByRole("region", { name: "Import report" })
    expect(report).toHaveTextContent(
      "Version 2: 1 new, 3 changed, 1 no longer included, 0 included again, 10 unchanged."
    )
    expect(report).toHaveTextContent("New: Dust")
    expect(report).toHaveTextContent("No longer included: Rust")
    const visible = report.cloneNode(true) as HTMLElement
    visible.querySelectorAll("[data-state=closed]").forEach((node) => node.remove())
    expect(visible).not.toHaveTextContent(/https?:\/\/example|IRI|skos|owl:/i)
    expect(within(dialog).getByLabelText("Version of the edition")).toHaveValue("2")
  })

  it("adds the edition as a new version after the check", async () => {
    const dialog = await checkFile()
    fireEvent.click(await within(dialog).findByRole("button", { name: "Add as new version" }))
    await waitFor(() => expect(importEdition).toHaveBeenCalledTimes(2))
    expect(vi.mocked(importEdition).mock.calls[1][0].body).toMatchObject({ version: "2", dry_run: false })
  })

  it("shows a missing version at the version field", async () => {
    vi.mocked(importEdition).mockRejectedValue({
      detail: "This file has no version.",
      errors: ["Give the version of this edition."],
      field: "version",
    })
    renderWithProviders(<EditionDialog slug="voc" kind="vocabulary" />)
    fireEvent.click(screen.getByRole("button", { name: "Upload newer edition" }))
    const dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("File"), { target: { files: [new File(["x"], "v.ttl")] } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Check file" }))
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Version of the edition")).toHaveAttribute("aria-invalid", "true")
    )
  })

  it("the versions tab offers it for vocabularies and ontologies only", async () => {
    vi.mocked(listReleases).mockResolvedValue({ data: [] } as never)
    const { unmount } = renderWithProviders(<ReleaseList slug="voc" kind="vocabulary" canUploadEdition />)
    expect(screen.getByRole("button", { name: "Upload newer edition" })).toBeInTheDocument()
    unmount()
    renderWithProviders(<ReleaseList slug="prof" kind="profile" canUploadEdition />)
    expect(screen.queryByRole("button", { name: "Upload newer edition" })).toBeNull()
  })
})
