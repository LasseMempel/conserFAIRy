import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { NavUser } from "@/components/nav-user"
import { SidebarProvider } from "@/components/ui/sidebar"
import { useSession } from "@/hooks/use-session"
import { renderWithProviders } from "@/test/render"

vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn(), useLogout: () => ({ logout: vi.fn() }) }))

function session(email: string | null) {
  vi.mocked(useSession).mockReturnValue({
    user: { id: "1", name: "Jane Doe", email, orcid: "0000-0002-1825-0097" },
    isAuthenticated: true,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  } as never)
}

describe("NavUser", () => {
  it("shows the ORCID iD when the email is private", () => {
    session(null)
    renderWithProviders(
      <SidebarProvider>
        <NavUser />
      </SidebarProvider>
    )
    expect(screen.getByText("Jane Doe")).toBeInTheDocument()
    expect(screen.getByText("0000-0002-1825-0097")).toBeInTheDocument()
  })

  it("shows the email when it is public", () => {
    session("jane@example.org")
    renderWithProviders(
      <SidebarProvider>
        <NavUser />
      </SidebarProvider>
    )
    expect(screen.getByText("jane@example.org")).toBeInTheDocument()
  })
})
