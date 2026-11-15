import type { ReactNode } from "react"

/**
 * Page title, an optional meta line and purpose sentence, and the page's actions (ADR-0023: at most one primary button;
 * everything else outline, ghost or in a menu).
 */
export function PageHeader({
  title,
  meta,
  purpose,
  actions,
}: {
  title: ReactNode
  meta?: ReactNode
  purpose?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="grid min-w-0 gap-1">
        <h1 className="text-xl font-semibold text-balance">{title}</h1>
        {meta && <div className="text-sm text-muted-foreground">{meta}</div>}
        {purpose && <p className="max-w-prose text-sm text-muted-foreground">{purpose}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
