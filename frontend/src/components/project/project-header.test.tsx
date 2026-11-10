import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ProjectHeader } from "@/components/project/project-header"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ deleteProject: vi.fn() }))

describe("ProjectHeader", () => {
  it("offers delete to owners", () => {
    renderWithProviders(<ProjectHeader project={projectFixture({ role: "owner" })} />)
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument()
    expect(screen.getByText("https://example.org/kur")).toBeInTheDocument()
  })

  it.each(["editor", "contributor", "viewer", null] as const)("hides delete for role %s", (role) => {
    renderWithProviders(<ProjectHeader project={projectFixture({ role })} />)
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull()
  })
})
