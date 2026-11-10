import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { ImportDialog } from "@/components/imports/import-dialog"
import { CreateProjectDialog } from "@/components/projects/create-project-dialog"
import { ProjectList } from "@/components/projects/project-list"
import { useSession } from "@/hooks/use-session"

export function ProjectListPage() {
  const { t } = useTranslation()
  const { isAuthenticated } = useSession()
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("projects.heading")}</h1>
        {isAuthenticated && (
          <div className="flex flex-wrap gap-2">
            <CreateProjectDialog />
            <ImportDialog kind="vocabulary" />
            <ImportDialog kind="ontology" />
            <ImportDialog kind="profile" />
            <Button variant="secondary" asChild>
              <Link to="/setup">{t("setup.trigger")}</Link>
            </Button>
          </div>
        )}
      </div>
      <ProjectList />
    </div>
  )
}
