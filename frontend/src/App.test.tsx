import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { App } from "@/App"
import { getProject, listProjects, listReleases } from "@/api/app/sdk.gen"
import { useSession } from "@/hooks/use-session"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn(), useLogout: () => ({ logout: vi.fn() }) }))
vi.mock("@/api/app/sdk.gen", () => ({ health: vi.fn(), listProjects: vi.fn(), getProject: vi.fn(), listReleases: vi.fn() }))

beforeEach(() => {
  vi.mocked(useSession).mockReturnValue(sessionFixture(false) as never)
  vi.mocked(listProjects).mockResolvedValue({ data: [projectFixture({ role: null, visibility: "public" })] } as never)
})

describe("App routes", () => {
  it("shows the project list at /", async () => {
    renderWithProviders(<App />, { route: "/" })
    expect(screen.getByRole("heading", { name: "Projects" })).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: "KuR ontology" })).toHaveAttribute("href", "/p/kur")
  })

  it("hides create and import for anonymous users", () => {
    renderWithProviders(<App />, { route: "/" })
    expect(screen.queryByRole("button", { name: "New project" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Import from file" })).toBeNull()
  })

  it("offers one main action and the imports in a menu when logged in", async () => {
    vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
    renderWithProviders(<App />, { route: "/" })
    expect(screen.getByRole("button", { name: "New project" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Import from file" }))
    expect(screen.getByRole("menuitem", { name: "Form…" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "Set up from files (step by step)…" })).toHaveAttribute("href", "/setup")
  })

  it("opens documentation projects on their records", async () => {
    vi.mocked(getProject).mockResolvedValue({ data: projectFixture({ kind: "documentation", origin: "new" }), response: { status: 200 } } as never)
    renderWithProviders(<App />, { route: "/p/kur" })
    expect(await screen.findByText("Choose the form first: records are filled in with it.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/p/kur/overview")
  })

  it("shows not found for unknown routes", () => {
    renderWithProviders(<App />, { route: "/nowhere" })
    expect(screen.getByRole("heading", { name: "Not found" })).toBeInTheDocument()
  })

  it("shows not found for a project the API answers 404 for", async () => {
    vi.mocked(getProject).mockResolvedValue({ data: undefined, error: { detail: "Not Found" }, response: { status: 404 } } as never)
    renderWithProviders(<App />, { route: "/p/secret" })
    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument()
  })

  it("opens the releases tab", async () => {
    vi.mocked(getProject).mockResolvedValue({ data: projectFixture(), response: { status: 200 } } as never)
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "0.1-entwurf", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    renderWithProviders(<App />, { route: "/p/kur/releases" })
    expect(await screen.findByText("0.1-entwurf")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Download" }))
    expect(screen.getByRole("menuitem", { name: "as JSON" })).toHaveAttribute("href", "/api/projects/kur/releases/0.1-entwurf")
  })
})
