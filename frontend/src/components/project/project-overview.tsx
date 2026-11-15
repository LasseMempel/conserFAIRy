import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { ImportReport, ImportSummary } from "@/components/imports/import-report"
import { MakeCopyDialog } from "@/components/project/make-copy-dialog"
import { PinnedProfile } from "@/components/records/pin-profile"
import { TechnicalDetails } from "@/components/technical-details"
import { ExternalLink } from "@/components/values/external-link"
import { LangText } from "@/components/values/lang-text"
import { licenseName } from "@/lib/licenses"

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

/** Profiles: what the form is and its one main action; fixed forms explain how to adapt them. */
function ProfileIntro({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  return (
    <section className="flex flex-wrap items-center justify-between gap-3">
      <p className="max-w-prose text-sm text-muted-foreground">
        {project.origin === "frozen" ? t("overview.profileFixed") : t("overview.profileOwn")}
      </p>
      <MakeCopyDialog project={project} />
    </section>
  )
}

/** Data models: the published versions of other data models this one builds on (ADR-0025 B3), by title and version. */
function BuildsOn({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  if (!project.imports?.length) return null
  return (
    <Row label={t("overview.buildsOn")}>
      <ul className="grid gap-1">
        {project.imports.map((release) => (
          <li key={release.project}>
            <Link className="underline" to={`/p/${release.project}`}>
              <LangText value={release.title} />
            </Link>{" "}
            <span className="text-muted-foreground">{t("overview.versionOf", { version: release.version })}</span>
          </li>
        ))}
      </ul>
    </Row>
  )
}

/**
 * The project's plain facts first (description, license, languages); web address, namespace, short name and the full import report
 * in the technical details (ADR-0023 A3). Documentation shows its form version, profiles their main action.
 */
export function ProjectOverview({ project }: { project: ProjectDetailOut }) {
  const { t, i18n } = useTranslation()
  const languages = project.languages.map(
    (lang) => new Intl.DisplayNames([i18n.language], { type: "language" }).of(lang) ?? lang
  )
  return (
    <div className="grid gap-6">
      {project.kind === "documentation" && <PinnedProfile project={project} />}
      {project.kind === "profile" && <ProfileIntro project={project} />}
      {project.import_report && <ImportSummary report={project.import_report} done />}
      <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        <Row label={t("project.description")}>
          {Object.keys(project.description).length ? (
            <LangText value={project.description} />
          ) : (
            <span className="text-muted-foreground">{t("overview.noDescription")}</span>
          )}
        </Row>
        <Row label={t("project.license")}>
          {project.license ? (
            <ExternalLink href={project.license}>{licenseName(project.license)}</ExternalLink>
          ) : (
            t("common.none")
          )}
        </Row>
        <Row label={t("project.languages")}>{languages.join(", ")}</Row>
        <BuildsOn project={project} />
      </dl>
      <TechnicalDetails
        rows={[
          { label: t("project.uri"), value: project.effective_uri, copy: project.effective_uri, mono: true },
          {
            label: t("project.namespace"),
            value: project.effective_namespace,
            copy: project.effective_namespace,
            mono: true,
          },
          {
            label: t("project.versionUri"),
            value: project.version_iri,
            copy: project.version_iri ?? undefined,
            mono: true,
          },
          { label: t("project.slug"), value: project.slug, mono: true },
          { label: t("project.created"), value: new Date(project.created_at).toLocaleString(i18n.language) },
        ]}
      >
        {project.import_report && (
          <section className="grid gap-2">
            <h2 className="text-sm font-medium">{t("project.importReport")}</h2>
            <ImportReport report={project.import_report} />
          </section>
        )}
      </TechnicalDetails>
    </div>
  )
}
