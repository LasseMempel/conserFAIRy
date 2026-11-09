import { screen, waitFor } from "@testing-library/react"
import { Route, Routes, useLocation } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { getSession } from "@/lib/auth-client"
import { AuthCallbackPage } from "@/pages/auth-callback"
import { renderWithProviders } from "@/test/render"

vi.mock("@/lib/auth-client", () => ({ getSession: vi.fn(), completeProviderSignup: vi.fn() }))

function Where() {
  const location = useLocation()
  return <p>{location.pathname + location.search}</p>
}

describe("AuthCallbackPage", () => {
  it("forwards the provider error from allauth to the error page", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/auth/error" element={<Where />} />
      </Routes>,
      { route: "/auth/callback?error=cancelled&error_process=login" },
    )
    await waitFor(() => expect(screen.getByText("/auth/error?error=cancelled")).toBeInTheDocument())
    expect(getSession).not.toHaveBeenCalled()
  })
})
