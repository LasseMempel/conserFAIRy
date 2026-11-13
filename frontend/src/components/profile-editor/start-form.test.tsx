import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, listProjects, listReleases, listSources, releaseClasses, startProfile } from "@/api/app/sdk.gen"
import type { ProfileOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { useSession } from "@/hooks/use-session"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({
  getProfile: vi.fn(), listSources: vi.fn(), listProjects: vi.fn(), listReleases: vi.fn(), releaseClasses: vi.fn(), startProfile: vi.fn(),
  profileProperties: vi.fn(),
}))
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const KUR = "https://www.w3id.org/conservation/terms/ontology/"
const EMPTY: ProfileOut = {
  revision: 2, widgets: { text: ["text"] }, ontology: { project: "kur", version: "0.1" }, root_class: KUR + "Objekt", fields: [], groups: [],
}
const MISSING = { detail: "This form has not been started yet.", code: "profile.missing" }
const formProject = (role: "editor" | "viewer") => projectFixture({ slug: "new-form", kind: "profile", origin: "new", status: "draft", role })

beforeEach(() => {
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(listProjects).mockResolvedValue({ data: [projectFixture({ slug: "kur", kind: "ontology", title: { en: "KuR data model" } })] } as never)
  vi.mocked(listReleases).mockResolvedValue({ data: [{ version: "0.1", created_at: "2026-11-10T10:00:00Z", created_by: null }] } as never)
  vi.mocked(releaseClasses).mockResolvedValue({ data: [{ uri: KUR + "Objekt", label: { en: "Object" }, definition: {} }] } as never)
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
})

describe("a form without a form yet (WP-112)", () => {
  it("editors choose what it documents; the designer then opens empty with Add field", async () => {
    vi.mocked(getProfile).mockRejectedValue(MISSING)
    vi.mocked(startProfile).mockResolvedValue({ data: EMPTY } as never)
    const { container } = renderWithProviders(<ProfileDesigner project={formProject("editor")} />)
    const start = await screen.findByRole("button", { name: "Start form" })
    expect(start).toBeDisabled()
    fireEvent.click(await screen.findByRole("button", { name: /^Object/ }))
    expect(container.textContent).not.toMatch(/http|www\.|Objekt/)
    fireEvent.click(start)
    await waitFor(() => expect(startProfile).toHaveBeenCalled())
    expect(vi.mocked(startProfile).mock.calls[0][0]).toMatchObject({
      path: { slug: "new-form" }, body: { ontology: "kur", version: "0.1", root_class: KUR + "Objekt" } })
    expect(await screen.findByRole("button", { name: /^Add field/ })).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("viewers only learn that the form has not been started", async () => {
    vi.mocked(getProfile).mockRejectedValue(MISSING)
    renderWithProviders(<ProfileDesigner project={formProject("viewer")} />)
    expect(await screen.findByText(/This form has not been started yet\./)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Start form" })).toBeNull()
  })

  it("an empty form offers Add field", async () => {
    vi.mocked(getProfile).mockResolvedValue({ data: EMPTY } as never)
    renderWithProviders(<ProfileDesigner project={formProject("editor")} />)
    expect(await screen.findByRole("button", { name: /^Add field/ })).toBeInTheDocument()
  })
})
