import { useTranslation } from "react-i18next"
import { useHealth } from "@/hooks/use-health"
import { cn } from "@/lib/utils"

/** Small indicator whether `/api/health` answers (WP-003: first use of the generated API client). */
export function BackendStatus() {
  const { t } = useTranslation()
  const { isOnline, isLoading } = useHealth()
  const label = isLoading ? t("health.checking") : isOnline ? t("health.online") : t("health.offline")
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" role="status" title={label}>
      <span
        aria-hidden
        className={cn("size-2 rounded-full", isLoading ? "bg-muted-foreground" : isOnline ? "bg-primary" : "bg-destructive")}
      />
      <span className="hidden md:inline">{label}</span>
    </span>
  )
}
