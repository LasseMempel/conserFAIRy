import type { ReactNode } from "react"
import { ExternalLinkIcon } from "lucide-react"
import { safeHttpUrl } from "@/lib/urls"
import { cn } from "@/lib/utils"

/** A link to a user-supplied URI: rendered as an anchor only for http(s) (ADR-0018), otherwise as plain text. */
export function ExternalLink({
  href,
  children,
  className,
}: {
  href: string | null | undefined
  children?: ReactNode
  className?: string
}) {
  const safe = safeHttpUrl(href)
  const label = children ?? href
  if (!safe) return <span className={cn("break-all", className)}>{label}</span>
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex items-center gap-1 break-all underline underline-offset-2", className)}
    >
      {label}
      <ExternalLinkIcon className="size-3 shrink-0" aria-hidden />
    </a>
  )
}
