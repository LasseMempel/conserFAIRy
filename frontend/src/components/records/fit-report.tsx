import { useTranslation } from "react-i18next"
import type { FitReportOut } from "@/api/app/types.gen"
import { TechnicalDetails } from "@/components/technical-details"
import { LangText } from "@/components/values/lang-text"

/** Which records fit a form version before switching (WP-100): fields that are gone by their current label; structure errors on demand. */
export function FitReport({ report }: { report: FitReportOut }) {
  const { t } = useTranslation()
  const hidden = report.not_fitting_total - report.not_fitting.length
  return (
    <section aria-label={t("pin.report.title")} className="grid gap-2 rounded-md border bg-muted/40 p-3 text-sm">
      <p className="font-medium">
        {report.total === 0
          ? t("pin.report.empty")
          : t("pin.report.summary", { fitting: report.fitting, total: report.total })}
      </p>
      {report.not_fitting.length > 0 && (
        <>
          <p>{t("pin.report.notFitting")}</p>
          <ul className="grid gap-1">
            {report.not_fitting.map((entry) => (
              <li key={entry.id}>
                <span className="font-medium">{entry.label ?? t("pin.report.untitled")}</span>
                {entry.fields.length > 0 && (
                  <>
                    :{" "}
                    {entry.fields.map((label, i) => (
                      <span key={i}>
                        {i > 0 && ", "}
                        <LangText value={label} />
                      </span>
                    ))}
                  </>
                )}
              </li>
            ))}
          </ul>
          {hidden > 0 && <p className="text-muted-foreground">{t("pin.report.more", { count: hidden })}</p>}
          <p className="text-muted-foreground">{t("pin.report.unchanged")}</p>
          <TechnicalDetails>
            <ul className="grid gap-1 font-mono text-xs">
              {report.not_fitting.flatMap((entry) =>
                entry.errors.map((error, i) => (
                  <li key={`${entry.id}-${i}`}>
                    {entry.id}: {error}
                  </li>
                ))
              )}
            </ul>
          </TechnicalDetails>
        </>
      )}
      {report.new_required.length > 0 && (
        <div className="grid gap-1">
          <p>{t("pin.report.newRequired")}</p>
          <ul className="grid gap-1">
            {report.new_required.map((entry, i) => (
              <li key={i}>
                <LangText value={entry.label} />: {t("pin.report.willWarn", { count: entry.records })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
