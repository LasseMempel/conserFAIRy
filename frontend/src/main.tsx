import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createBrowserRouter, RouterProvider } from "react-router-dom"

import "./index.css"
import "@/i18n"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { configureApiClient } from "@/lib/api-client"
import { routerBasename } from "@/lib/paths"
import { applyTheme } from "@/themes"

configureApiClient()
applyTheme()

// Create a client for React Query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Default options for all queries
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
})

// A data router (needed by useBlocker for the unsaved-changes dialog); App keeps its <Routes> tree under one catch-all route.
// basename = the path prefix (WP-105), so every route and link stays relative to it.
const router = createBrowserRouter([{ path: "*", element: <App /> }], { basename: routerBasename() })

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>
)
