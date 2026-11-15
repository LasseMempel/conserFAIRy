import { useTranslation } from "react-i18next"
import { PageHeader } from "@/components/page-header"
import { ImportMenu } from "@/components/imports/import-menu"
import { CreateProjectDialog } from "@/components/projects/create-project-dialog"
import { ProjectList } from "@/components/projects/project-list"
import { useSession } from "@/hooks/use-session"

export function ProjectListPage() {
  const { t } = useTranslation()
  const { isAuthenticated } = useSession()
  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <PageHeader
        title={t("projects.heading")}
        actions={
          isAuthenticated && (
            <>
              <ImportMenu />
              <CreateProjectDialog />
            </>
          )
        }
      />
      <ProjectList />
    </div>
  )
}
