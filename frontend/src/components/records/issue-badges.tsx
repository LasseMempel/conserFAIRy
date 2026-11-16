import { useTranslation } from "react-i18next"
import type { Issue } from "@/api/app/types.gen"
import { Badge } from "@/components/ui/badge"

/** Warning and note counts of a record's stored issues (ADR-0017). */
export function IssueBadges({ issues }: { issues: Issue[] }) {
  const { t } = useTranslation()
  const warnings = issues.filter((i) => i.level === "warning").length
  const infos = issues.length - warnings
  return (
    <span className="flex flex-wrap gap-1">
      {warnings > 0 && <Badge variant="destructive">{t("records.warnings", { count: warnings })}</Badge>}
      {infos > 0 && <Badge variant="secondary">{t("records.infos", { count: infos })}</Badge>}
    </span>
  )
}
