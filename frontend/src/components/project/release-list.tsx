import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { DownloadMenu } from "@/components/download-menu"
import { PublishVersionDialog } from "@/components/project/publish-version-dialog"
import { EditionDialog } from "@/components/imports/edition-dialog"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toProblem } from "@/lib/api-errors"
import { linkedDataDownloads, projectRdfUrl, releaseExportUrl, vocabularyDownloads } from "@/lib/export-urls"
import { appPath } from "@/lib/paths"

/** Download URL of a release snapshot (JSON, `GET /api/projects/{slug}/releases/{version}`); a plain link, not a fetch. */
function releaseUrl(slug: string, version: string): string {
  return appPath(`/api/projects/${encodeURIComponent(slug)}/releases/${encodeURIComponent(version)}`)
}

/** The published versions of a project with "Publish version" for editors and owners (WP-022), or "Upload newer edition" for
 * owners of a frozen vocabulary or ontology (WP-098); one download menu each. */
export function ReleaseList({
  slug,
  kind,
  canPublish = false,
  canUploadEdition = false,
}: {
  slug: string
  kind?: string
  canPublish?: boolean
  canUploadEdition?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t("project.tab.releases")}</h2>
        {canPublish && <PublishVersionDialog slug={slug} />}
        {canUploadEdition && (kind === "vocabulary" || kind === "ontology") && (
          <EditionDialog slug={slug} kind={kind} />
        )}
      </div>
      <ReleaseTable slug={slug} kind={kind} />
    </div>
  )
}

function ReleaseTable({ slug, kind }: { slug: string; kind?: string }) {
  const { t, i18n } = useTranslation()
  const releases = useQuery(listReleasesOptions({ path: { slug } }))
  if (releases.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (releases.error) return <ProblemAlert problem={toProblem(releases.error)} />
  if (!releases.data?.length)
    return <p className="max-w-prose text-sm text-muted-foreground">{t("project.noReleases")}</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("project.version")}</TableHead>
          <TableHead>{t("project.created")}</TableHead>
          <TableHead>{t("project.createdBy")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("exports.download")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {releases.data.map((release) => (
          <TableRow key={release.version}>
            <TableCell className="font-mono">{release.version}</TableCell>
            <TableCell>{new Date(release.created_at).toLocaleString(i18n.language)}</TableCell>
            <TableCell>{release.created_by ?? t("common.none")}</TableCell>
            <TableCell>
              <DownloadMenu
                variant="ghost"
                downloads={[
                  ...(kind === "documentation"
                    ? linkedDataDownloads((format) => releaseExportUrl(slug, release.version, format), t)
                    : []),
                  ...(kind === "vocabulary"
                    ? vocabularyDownloads((format) => projectRdfUrl(slug, format, release.version), t)
                    : []),
                  { label: t("exports.json"), href: releaseUrl(slug, release.version) },
                ]}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
