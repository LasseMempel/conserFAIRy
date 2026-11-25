import { useTranslation } from "react-i18next"
import type { Issue } from "@/api/app/types.gen"
import { Badge } from "@/components/ui/badge"

/** Counts of a record's stored issues by level (ADR-0017, WP-213): violations in the destructive colour, warnings muted. */
export function IssueBadges({ issues }: { issues: Issue[] }) {
  const { t } = useTranslation()
  const violations = issues.filter((i) => i.level === "violation").length
  const warnings = issues.length - violations
  return (
    <span className="flex flex-wrap gap-1">
      {violations > 0 && <Badge variant="destructive">{t("records.violations", { count: violations })}</Badge>}
      {warnings > 0 && <Badge variant="secondary">{t("records.warnings", { count: warnings })}</Badge>}
    </span>
  )
}
