import { useTranslation } from "react-i18next"
import type { ProjectOwner } from "@/api/app/types.gen"
import { OrcidLink } from "@/components/values/orcid-link"
import { NAMED } from "@/hooks/use-owner-summary"
import { cn } from "@/lib/utils"

/** Who a personal data model belongs to, in muted text after its title; `links` adds each named person's ORCID icon. */
export function ProjectOwners({
  owners = [],
  links = false,
  className,
}: {
  owners?: ProjectOwner[]
  links?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  if (!owners.length) return null
  const named = owners.slice(0, NAMED)
  const more = owners.length - named.length
  return (
    <span className={cn("text-sm text-muted-foreground", className)} data-owners>
      {named.map((owner, index) => (
        <span key={`${owner.orcid ?? ""} ${owner.name}`}>
          {index > 0 && ", "}
          {owner.name}
          {links && owner.orcid && <OrcidLink orcid={owner.orcid} name={owner.name} />}
        </span>
      ))}
      {more > 0 && ` ${t("owners.more", { count: more })}`}
    </span>
  )
}
