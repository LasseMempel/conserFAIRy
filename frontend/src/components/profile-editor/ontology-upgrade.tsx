import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ProfileOut, UpgradeReportOut, UsedElement } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { TechnicalDetails } from "@/components/technical-details"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { LangText } from "@/components/values/lang-text"
import { useMoveOntology } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"

/**
 * "A newer version of the data model is available" (WP-099): a check first lists what the newer release lacks (blocks) or marks
 * outdated (warns), by class and field names; the move needs a clean copy, since it changes the revision the copy is based on.
 */
export function OntologyUpgrade({ slug, profile, dirty }: { slug: string; profile: ProfileOut; dirty: boolean }) {
  const { t } = useTranslation()
  const releases = useQuery({ ...listReleasesOptions({ path: { slug: profile.ontology.project } }), retry: false })
  const [report, setReport] = useState<{ version: string; report: UpgradeReportOut } | null>(null)
  const move = useMoveOntology(slug)
  const list = releases.data ?? []
  const current = list.findIndex((r) => r.version === profile.ontology.version)
  const newest = current >= 0 && current < list.length - 1 ? list[list.length - 1].version : null
  if (!newest) return null
  const checked = report?.version === newest ? report.report : null
  const check = () =>
    move.mutate(
      { version: newest, revision: profile.revision, dry_run: true },
      { onSuccess: (result) => setReport({ version: newest, report: result.report }) }
    )
  const use = () => move.mutate({ version: newest, revision: profile.revision }, { onSuccess: () => setReport(null) })
  return (
    <Alert>
      <AlertDescription className="grid gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <span>{t("designer.upgrade.available", { version: newest })}</span>
          {dirty ? (
            <span className="text-muted-foreground">{t("designer.upgrade.saveFirst")}</span>
          ) : checked ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={use}
              disabled={checked.missing_total > 0 || move.isPending}
            >
              {t("designer.upgrade.use", { version: newest })}
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={check} disabled={move.isPending}>
              {t("designer.upgrade.check")}
            </Button>
          )}
        </div>
        {checked && !dirty && <UpgradeReport report={checked} />}
        {move.error && <ProblemAlert problem={toProblem(move.error)} />}
      </AlertDescription>
    </Alert>
  )
}

function UpgradeReport({ report }: { report: UpgradeReportOut }) {
  const { t } = useTranslation()
  const all = [...report.missing, ...report.deprecated]
  return (
    <section aria-label={t("designer.upgrade.check")} className="grid gap-2 text-sm">
      {report.missing_total === 0 && <p>{t("designer.upgrade.fits")}</p>}
      <Elements title={t("designer.upgrade.missing")} items={report.missing} total={report.missing_total} />
      {report.missing_total > 0 && <p className="text-muted-foreground">{t("designer.upgrade.blocked")}</p>}
      <Elements title={t("designer.upgrade.deprecated")} items={report.deprecated} total={report.deprecated_total} />
      {all.length > 0 && (
        <TechnicalDetails>
          <ul className="grid gap-1 font-mono text-xs">
            {all.map((e) => (
              <li key={e.uri}>{e.uri}</li>
            ))}
          </ul>
        </TechnicalDetails>
      )}
    </section>
  )
}

function Elements({ title, items, total }: { title: string; items: UsedElement[]; total: number }) {
  const { t } = useTranslation()
  if (items.length === 0) return null
  return (
    <div className="grid gap-1">
      <p>{title}</p>
      <ul className="grid gap-1">
        {items.map((e) => (
          <li key={e.uri}>
            <span className="font-medium">
              <LangText value={e.label} />
            </span>
            :{" "}
            {[
              ...(e.root ? [t("designer.upgrade.root")] : []),
              ...e.fields.map((label, i) => <LangText key={i} value={label} />),
            ].map((part, i) => (
              <span key={i}>
                {i > 0 && ", "}
                {part}
              </span>
            ))}
          </li>
        ))}
      </ul>
      {total > items.length && (
        <p className="text-muted-foreground">{t("designer.upgrade.more", { count: total - items.length })}</p>
      )}
    </div>
  )
}
