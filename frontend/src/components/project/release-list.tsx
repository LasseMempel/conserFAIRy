import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { PublishVersionDialog } from "@/components/project/publish-version-dialog"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RdfDownloads } from "@/components/records/rdf-downloads"
import { toProblem } from "@/lib/api-errors"
import { releaseExportUrl } from "@/lib/export-urls"

/** Download URL of a release snapshot (JSON, `GET /api/projects/{slug}/releases/{version}`); a plain link, not a fetch. */
function releaseUrl(slug: string, version: string): string {
  return `/api/projects/${encodeURIComponent(slug)}/releases/${encodeURIComponent(version)}`
}

/** The releases of a project with "Publish version" for editors and owners (WP-022); a JSON download each, documentation also RDF. */
export function ReleaseList({ slug, kind, canPublish = false }: { slug: string; kind?: string; canPublish?: boolean }) {
  return (
    <div className="grid gap-4">
      {canPublish && <div><PublishVersionDialog slug={slug} /></div>}
      <ReleaseTable slug={slug} kind={kind} />
    </div>
  )
}

function ReleaseTable({ slug, kind }: { slug: string; kind?: string }) {
  const { t, i18n } = useTranslation()
  const releases = useQuery(listReleasesOptions({ path: { slug } }))
  if (releases.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (releases.error) return <ProblemAlert problem={toProblem(releases.error)} />
  if (!releases.data?.length) return <p className="text-sm text-muted-foreground">{t("project.noReleases")}</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("project.version")}</TableHead>
          <TableHead>{t("project.created")}</TableHead>
          <TableHead>{t("project.createdBy")}</TableHead>
          <TableHead><span className="sr-only">{t("project.download")}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {releases.data.map((release) => (
          <TableRow key={release.version}>
            <TableCell className="font-mono">{release.version}</TableCell>
            <TableCell>{new Date(release.created_at).toLocaleString(i18n.language)}</TableCell>
            <TableCell>{release.created_by ?? t("common.none")}</TableCell>
            <TableCell>
              <span className="flex flex-wrap items-center gap-3">
                <a href={releaseUrl(slug, release.version)} download className="underline underline-offset-2">{t("project.download")}</a>
                {kind === "documentation" && <RdfDownloads url={(format) => releaseExportUrl(slug, release.version, format)} label={t("exports.rdf")} />}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
