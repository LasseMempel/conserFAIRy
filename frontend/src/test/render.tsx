import type { ReactElement } from "react"
import { render } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { EditorProvider } from "@/components/resources/edit/editor-context"
import type { Editor } from "@/components/resources/edit/use-editor"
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

/** Render a resource editor part alone (`useEditor` throws outside a provider): `renderWithProviders` inside an `EditorProvider`
 * with a project `test` in German and English, no tree and no references unless `editor` says otherwise. */
export function renderInEditor(
  ui: ReactElement,
  editor: Partial<Omit<Editor, "refs">> = {},
  options: Parameters<typeof renderWithProviders>[1] = {}
) {
  const context = {
    languages: ["de", "en"],
    refs: { label: () => null, open: () => {} },
    self: null,
    ...editor.context,
  }
  return renderWithProviders(
    <EditorProvider slug="test" {...editor} context={context}>
      {ui}
    </EditorProvider>,
    options
  )
}
