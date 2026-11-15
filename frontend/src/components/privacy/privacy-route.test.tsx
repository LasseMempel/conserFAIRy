import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { App } from "@/App"
import { listProjects } from "@/api/app/sdk.gen"
import { useSession } from "@/hooks/use-session"
import { sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn(), useLogout: () => ({ logout: vi.fn() }) }))
vi.mock("@/api/app/sdk.gen")
vi.mock("@/themes", async (original) => {
  const themes = await original<typeof import("@/themes")>()
  return { ...themes, theme: themes.resolveTheme("nfdi4objects") }
})

describe("/privacy (WP-108)", () => {
  it("loads signed out; the footer and the sign-in menu link to it", async () => {
    vi.mocked(useSession).mockReturnValue(sessionFixture(false) as never)
    vi.mocked(listProjects).mockResolvedValue({ data: [] } as never)
    renderWithProviders(<App />, { route: "/privacy" })
    expect(screen.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeInTheDocument()
    const footer = screen.getByRole("contentinfo")
    expect(within(footer).getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy")
    fireEvent.pointerDown(screen.getByRole("button", { name: /Sign in/ }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    expect(await screen.findByRole("menuitem", { name: "Sign in with ORCID" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "Sign-in with ORCID — privacy notice" })).toHaveAttribute(
      "href",
      "/privacy"
    )
  })
})
