import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { listReleases, moveProfileOntology } from "@/api/app/sdk.gen"
import type { ProfileOut, UpgradeReportOut } from "@/api/app/types.gen"
import { OntologyUpgrade } from "@/components/profile-editor/ontology-upgrade"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const KUR = "https://www.w3id.org/conservation/terms/ontology/"
const PROFILE = { revision: 7, ontology: { project: "kur", version: "0.1" } } as ProfileOut
const RELEASES = ["0.1", "0.2"].map((version) => ({ version, created_at: "2026-11-10T10:00:00Z", created_by: null }))

function reportWith(patch: Partial<UpgradeReportOut>): UpgradeReportOut {
  return { missing: [], missing_total: 0, deprecated: [], deprecated_total: 0, ...patch }
}

async function check(report: UpgradeReportOut) {
  vi.mocked(listReleases).mockResolvedValue({ data: RELEASES } as never)
  vi.mocked(moveProfileOntology).mockResolvedValue({ data: { report, profile: PROFILE } } as never)
  renderWithProviders(<OntologyUpgrade slug="prof" profile={PROFILE} dirty={false} />)
  expect(await screen.findByText("A newer version of the data model is available (version 0.2).")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Check form" }))
  await waitFor(() => expect(moveProfileOntology).toHaveBeenCalled())
  expect(vi.mocked(moveProfileOntology).mock.calls[0][0]).toMatchObject({
    path: { slug: "prof" },
    body: { version: "0.2", revision: 7, dry_run: true },
  })
  return screen.findByRole("region", { name: "Check form" })
}

describe("OntologyUpgrade", () => {
  it("names missing classes and the fields using them in plain words; the move stays disabled", async () => {
    const region = await check(
      reportWith({
        missing_total: 1,
        missing: [{ uri: KUR + "Material", label: { en: "Material" }, fields: [{ en: "Material used" }], root: false }],
      })
    )
    expect(region).toHaveTextContent("Material: Material used")
    expect(
      within(region).getByText("Nothing has been changed. Remove or change these fields first.")
    ).toBeInTheDocument()
    const visible = region.cloneNode(true) as HTMLElement
    visible.querySelectorAll("[data-state=closed]").forEach((node) => node.remove())
    expect(visible).not.toHaveTextContent(/https?:|IRI|ontology|owl:/i)
    expect(screen.getByRole("button", { name: "Use version 0.2" })).toBeDisabled()
  })

  it("warnings only: the move is sent without dry run", async () => {
    await check(
      reportWith({
        deprecated_total: 1,
        deprecated: [{ uri: KUR + "Old", label: { en: "Old part" }, fields: [], root: true }],
      })
    )
    expect(screen.getByText(/Old part/).closest("li")).toHaveTextContent(
      "Old part: the kind of thing the form describes"
    )
    fireEvent.click(screen.getByRole("button", { name: "Use version 0.2" }))
    await waitFor(() => expect(moveProfileOntology).toHaveBeenCalledTimes(2))
    expect(vi.mocked(moveProfileOntology).mock.calls[1][0].body).toEqual({ version: "0.2", revision: 7 })
  })

  it("shows nothing when the profile uses the newest version, and asks to save a changed copy first", async () => {
    vi.mocked(listReleases).mockResolvedValue({ data: RELEASES } as never)
    const { unmount } = renderWithProviders(
      <OntologyUpgrade
        slug="prof"
        profile={{ ...PROFILE, ontology: { project: "kur", version: "0.2" } }}
        dirty={false}
      />
    )
    await waitFor(() => expect(listReleases).toHaveBeenCalled())
    expect(screen.queryByText(/newer version/)).toBeNull()
    unmount()
    renderWithProviders(<OntologyUpgrade slug="prof" profile={PROFILE} dirty />)
    expect(await screen.findByText("Save your changes before you move to the newer version.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Check form" })).toBeNull()
  })
})
