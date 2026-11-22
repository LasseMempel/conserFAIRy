import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChevronRightIcon } from "lucide-react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { CopyButton } from "@/components/values/copy-button"

/** One row of the panel; `copy` adds a copy button (web addresses), `mono` sets technical values in monospace. */
export type TechnicalRow = { label: string; value: ReactNode; copy?: string; mono?: boolean; title?: string }

/**
 * The closed "Technical details" panel (ADR-0023): semantic and technical values on demand, never in the default view.
 * Rows without a value are left out; `children` add free content (e.g. a full import report) below the rows. `defaultOpen`: open
 * on mount (e.g. to show an error inside).
 */
export function TechnicalDetails({
  rows = [],
  label,
  children,
  defaultOpen = false,
}: {
  rows?: TechnicalRow[]
  label?: string
  children?: ReactNode
  defaultOpen?: boolean
}) {
  const { t } = useTranslation()
  const shown = rows.filter((row) => row.value !== undefined && row.value !== null && row.value !== "")
  if (shown.length === 0 && !children) return null
  return (
    <Collapsible defaultOpen={defaultOpen} className="group/technical rounded-md border bg-card">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="w-full justify-start text-muted-foreground">
          <ChevronRightIcon className="transition-transform group-data-[state=open]/technical:rotate-90" />
          {label ?? t("technical.title")}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-3 px-3 pb-3">
        {shown.length > 0 && (
          <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-3 gap-y-1 text-xs">
            {shown.map((row) => (
              <div key={row.label} className="contents">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="flex min-w-0 items-center gap-1">
                  <span className={row.mono ? "font-mono break-all" : "break-words"} title={row.title}>
                    {row.value}
                  </span>
                  {row.copy && <CopyButton value={row.copy} />}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

/** "Advanced": choices most people never need (short name, web address prefix), closed unless the caller opens it (ADR-0023 A4). */
export function Advanced({
  open,
  onOpenChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="group/advanced grid gap-3">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="justify-self-start text-muted-foreground">
          <ChevronRightIcon className="transition-transform group-data-[state=open]/advanced:rotate-90" />
          {t("technical.advanced")}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid gap-4">{children}</CollapsibleContent>
    </Collapsible>
  )
}
