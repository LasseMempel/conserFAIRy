import type { ReactElement } from "react"
import { render } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"

/** Render a component with the app's providers (query client, data router as in main.tsx, theme, tooltips). `history`: earlier
 * entries, so tests can go back (`router.navigate(-1)`). */
export function renderWithProviders(
  ui: ReactElement,
  { route = "/", history = [] }: { route?: string; history?: string[] } = {}
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: "*", element: <TooltipProvider>{ui}</TooltipProvider> }], {
    initialEntries: [...history, route],
  })
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
  return { ...result, router, queryClient }
}
