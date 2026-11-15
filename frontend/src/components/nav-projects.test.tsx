import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { listProjects } from "@/api/app/sdk.gen"
import { NavProjects } from "@/components/nav-projects"
import { SidebarProvider } from "@/components/ui/sidebar"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

describe("NavProjects", () => {
  it("lists memberships only, not public projects everyone can work in", async () => {
    vi.mocked(listProjects).mockResolvedValue({
      data: [
        projectFixture({ slug: "mine", title: { en: "My documentation" }, role: "owner", member: true }),
        projectFixture({
          slug: "public-seed",
          title: { en: "Public thesaurus" },
          role: "contributor",
          member: false,
          visibility: "public",
        }),
      ],
    } as never)
    renderWithProviders(
      <SidebarProvider>
        <NavProjects />
      </SidebarProvider>
    )
    expect(await screen.findByRole("link", { name: "My documentation" })).toHaveAttribute("href", "/p/mine")
    expect(screen.queryByRole("link", { name: "Public thesaurus" })).toBeNull()
  })
})
