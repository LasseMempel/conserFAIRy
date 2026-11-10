import { Routes, Route } from "react-router-dom"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AuthLayout } from "@/layouts/AuthLayout"
import { AppLayout } from "@/layouts/AppLayout"
import { ProjectLayout } from "@/layouts/ProjectLayout"
import { AuthErrorPage } from "@/pages/auth-error"
import { AuthCallbackPage } from "@/pages/auth-callback"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { ProjectListPage } from "@/pages/ProjectListPage"
import { ProjectOverviewPage } from "@/pages/ProjectOverviewPage"
import { ProjectReleasesPage } from "@/pages/ProjectReleasesPage"
import { SetupPage } from "@/pages/SetupPage"

export function App() {
  return (
    <TooltipProvider>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/auth/error" element={<AuthErrorPage />} />
        </Route>

        <Route element={<AppLayout />}>
          <Route index element={<ProjectListPage />} />
          <Route path="/setup" element={<SetupPage />} />
          <Route path="/p/:slug" element={<ProjectLayout />}>
            <Route index element={<ProjectOverviewPage />} />
            <Route path="releases" element={<ProjectReleasesPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </TooltipProvider>
  )
}

export default App
