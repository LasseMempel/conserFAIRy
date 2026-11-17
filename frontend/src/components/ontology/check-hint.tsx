import { useTranslation } from "react-i18next"
import { TriangleAlertIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { CheckCode, OntologyChecks } from "@/hooks/use-ontology-checks"

/** The hint of one entry (WP-144) in plain words; nothing when it has none. `short`: only the icon and a few words (lists). */
export function CheckHint({ code, short = false }: { code: CheckCode | undefined; short?: boolean }) {
  const { t } = useTranslation()
  if (!code) return null
  const key = code.replace("ontology.", "") as "no_crm_superclass" | "no_crm_superproperty" | "term_property_unaligned"
  const text = t(`ontology.checks.${key}`)
  if (short) {
    return (
      <Badge variant="outline" title={text} aria-label={text}>
        <TriangleAlertIcon aria-hidden />
        {t("ontology.checks.badge")}
      </Badge>
    )
  }
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground" role="note">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {text}
    </p>
  )
}

/** "3 hints" above a view; nothing without hints. */
export function CheckCount({ checks }: { checks: OntologyChecks }) {
  const { t } = useTranslation()
  if (!checks.count) return null
  return <p className="text-sm text-muted-foreground">{t("ontology.checks.count", { count: checks.count })}</p>
}
