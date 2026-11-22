import { Routes, Route } from "react-router-dom"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AuthLayout } from "@/layouts/AuthLayout"
import { AppLayout } from "@/layouts/AppLayout"
import { ProjectLayout } from "@/layouts/ProjectLayout"
import { AuthErrorPage } from "@/pages/auth-error"
import { AuthCallbackPage } from "@/pages/auth-callback"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { OrganisationPage } from "@/pages/OrganisationPage"
import { PrivacyPage } from "@/pages/PrivacyPage"
import { ProjectClassesPage } from "@/pages/ProjectClassesPage"
import { ProjectConceptsPage } from "@/pages/ProjectConceptsPage"
import { ProjectFormPage } from "@/pages/ProjectFormPage"
import { ProjectListPage } from "@/pages/ProjectListPage"
import { ProjectMembersPage } from "@/pages/ProjectMembersPage"
import { ProjectIndexPage, ProjectOverviewPage } from "@/pages/ProjectOverviewPage"
import { ProjectPropertiesPage } from "@/pages/ProjectPropertiesPage"
import { ProjectRecordsPage } from "@/pages/ProjectRecordsPage"
import { ProjectReleasesPage } from "@/pages/ProjectReleasesPage"
import { ProjectHeaderPage } from "@/pages/ProjectHeaderPage"
import { RecordPage } from "@/pages/RecordPage"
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
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/o/:segment" element={<OrganisationPage />} />
          <Route path="/p/:slug" element={<ProjectLayout />}>
            <Route index element={<ProjectIndexPage />} />
            <Route path="overview" element={<ProjectOverviewPage />} />
            <Route path="form" element={<ProjectFormPage />} />
            <Route path="concepts" element={<ProjectConceptsPage />} />
            <Route path="scheme" element={<ProjectHeaderPage />} />
            <Route path="header" element={<ProjectHeaderPage />} />
            <Route path="classes" element={<ProjectClassesPage />} />
            <Route path="properties" element={<ProjectPropertiesPage />} />
            <Route path="records" element={<ProjectRecordsPage />} />
            <Route path="records/new" element={<RecordPage isNew />} />
            <Route path="records/:recordId" element={<RecordPage />} />
            <Route path="releases" element={<ProjectReleasesPage />} />
            <Route path="members" element={<ProjectMembersPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </TooltipProvider>
  )
}

export default App
