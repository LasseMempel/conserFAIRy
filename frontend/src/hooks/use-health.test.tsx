import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { health } from "@/api/app/sdk.gen"
import { useHealth } from "@/hooks/use-health"

vi.mock("@/api/app/sdk.gen", () => ({ health: vi.fn() }))

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe("useHealth", () => {
  it("is online when the generated client returns ok", async () => {
    vi.mocked(health).mockResolvedValue({ data: { status: "ok" } } as never)
    const { result } = renderHook(() => useHealth(), { wrapper })
    await waitFor(() => expect(result.current.isOnline).toBe(true))
  })

  it("is offline when the request fails", async () => {
    vi.mocked(health).mockRejectedValue(new Error("network"))
    const { result } = renderHook(() => useHealth(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.isOnline).toBe(false)
  })
})
