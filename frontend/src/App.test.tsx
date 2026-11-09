import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { App } from "@/App"
import { renderWithProviders } from "@/test/render"

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({ user: null, isAuthenticated: false, isLoading: false, error: null, refetch: vi.fn() }),
  useLogout: () => ({ logout: vi.fn() }),
}))

describe("App", () => {
  it("renders the dashboard route", () => {
    renderWithProviders(<App />, { route: "/" })
    expect(screen.getByText("Main content")).toBeInTheDocument()
  })
})
