import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useFormState } from "@/components/record-form/form-context"
import { issueText } from "@/components/record-form/messages"
import { langText, type Ui } from "@/components/record-form/schema"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"

/** Codes the form already shows live from the conformance schema; stored copies of them would only be stale. */
const LIVE_CODES = new Set(["field.missing", "field.recommended"])

/**
 * Label, obligation, description and messages of one field. Label and messages are linked to the input (`htmlFor`,
 * `aria-describedby`; radio groups use `aria-labelledby` = `<id>-label`); a structure error is shown instead of hints, hints are
 * notes (`role="note"`, ADR-0017).
 */
export function FieldShell({
  id,
  at,
  ui,
  children,
  labelled = true,
}: {
  id: string
  at: string
  ui: Ui
  children: (describedBy: string | undefined) => ReactNode
  labelled?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { errors, missing, issues } = useFormState()
  const title = langText(ui["ui:title"], i18n.language)
  const description = langText(ui["ui:description"], i18n.language)
  const obligation = ui["ui:obligation"]
  const error = errors.has(at)
  const stored = (issues.get(at) ?? []).filter((issue) => !LIVE_CODES.has(issue.code))
  const hint = missing.has(at)
    ? obligation === "recommended"
      ? t("recordForm.missingRecommended")
      : t("recordForm.missingMandatory")
    : null
  const messageId = `${id}-msg`
  const hasMessage = error || hint !== null || stored.length > 0
  return (
    <div className="grid gap-1.5" data-pointer={at}>
      <div className="flex flex-wrap items-center gap-2">
        {labelled ? (
          <Label id={`${id}-label`} htmlFor={id} className={error ? "text-destructive" : undefined}>
            {title}
          </Label>
        ) : (
          <span className="text-sm font-medium">{title}</span>
        )}
        {obligation && obligation !== "optional" && (
          <Badge variant={obligation === "mandatory" ? "default" : "secondary"}>
            {t(`recordForm.levels.${obligation}`)}
          </Badge>
        )}
      </div>
      {description && <p className="text-xs whitespace-pre-line text-muted-foreground">{description}</p>}
      {children(hasMessage ? messageId : undefined)}
      {hasMessage && (
        <div id={messageId} className="grid gap-0.5 text-xs">
          {error && <p className="text-destructive">{t("recordForm.invalid")}</p>}
          {!error && hint && (
            <p role="note" className="text-muted-foreground">
              {hint}
            </p>
          )}
          {!error &&
            stored.map((issue) => (
              <p
                key={issue.code}
                role="note"
                className={issue.level === "violation" ? "text-destructive" : "text-muted-foreground"}
              >
                {issueText(t, issue.message, issue.code)}
              </p>
            ))}
        </div>
      )}
    </div>
  )
}
