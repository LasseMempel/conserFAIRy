import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { ImportReport } from "@/components/imports/import-report"
import { MakeCopyDialog } from "@/components/project/make-copy-dialog"
import { PinnedProfile } from "@/components/records/pin-profile"
import { ExternalLink } from "@/components/values/external-link"
import { LangText } from "@/components/values/lang-text"

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

/** Description, identifiers, license, languages, the pinned profile (documentation) and — for imported projects — the import report. */
export function ProjectOverview({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="grid gap-6">
      {project.kind === "documentation" && <PinnedProfile project={project} />}
      {project.kind === "profile" && <div><MakeCopyDialog project={project} /></div>}
      <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        <Row label={t("project.description")}><LangText value={project.description} /></Row>
        <Row label={t("project.namespace")}><span className="font-mono">{project.effective_namespace}</span></Row>
        <Row label={t("project.uri")}><span className="font-mono">{project.effective_uri}</span></Row>
        <Row label={t("project.license")}>{project.license ? <ExternalLink href={project.license} /> : t("common.none")}</Row>
        <Row label={t("project.languages")}>{project.languages.join(", ")}</Row>
        <Row label={t("project.created")}>{new Date(project.created_at).toLocaleString(i18n.language)}</Row>
      </dl>
      {project.import_report && (
        <section className="grid gap-2">
          <h2 className="text-base font-medium">{t("project.importReport")}</h2>
          <ImportReport report={project.import_report} />
        </section>
      )}
    </div>
  )
}
