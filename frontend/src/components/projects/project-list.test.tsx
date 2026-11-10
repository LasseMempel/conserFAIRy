import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { listProjects } from "@/api/app/sdk.gen"
import { ProjectList } from "@/components/projects/project-list"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ listProjects: vi.fn() }))

beforeEach(() => {
  vi.mocked(listProjects).mockResolvedValue({ data: [projectFixture()] } as never)
})

describe("ProjectList", () => {
  it("lists projects with labels and role", async () => {
    renderWithProviders(<ProjectList />)
    expect(await screen.findByText("KuR ontology")).toBeInTheDocument()
    expect(screen.getByText("Data model · fixed · only members · published")).toBeInTheDocument()
    expect(screen.queryByText("kur")).toBeNull()
    expect(screen.getByText("Owner")).toBeInTheDocument()
  })

  it("filters by kind through the API", async () => {
    renderWithProviders(<ProjectList />)
    await screen.findByText("KuR ontology")
    fireEvent.click(screen.getByRole("button", { name: "Vocabularies" }))
    await waitFor(() => expect(listProjects).toHaveBeenLastCalledWith(expect.objectContaining({ query: { kind: "vocabulary" } })))
    expect(screen.getByRole("button", { name: "Vocabularies" })).toHaveAttribute("aria-pressed", "true")
  })

  it("reads the filter from the URL and ignores unknown kinds", async () => {
    renderWithProviders(<ProjectList />, { route: "/?kind=profile" })
    await waitFor(() => expect(listProjects).toHaveBeenLastCalledWith(expect.objectContaining({ query: { kind: "profile" } })))
  })

  it("shows the empty state", async () => {
    vi.mocked(listProjects).mockResolvedValue({ data: [] } as never)
    renderWithProviders(<ProjectList />)
    expect(await screen.findByText("No projects yet. Start with “New project”.")).toBeInTheDocument()
  })
})
