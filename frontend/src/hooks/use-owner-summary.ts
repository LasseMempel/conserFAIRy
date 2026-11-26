import { useTranslation } from "react-i18next"
import type { ProjectOwner } from "@/api/app/types.gen"

/** At most two owners are named, the rest counted (WP-211 D1). */
export const NAMED = 2

/** The owners of a personal project as a short text: "Anna M., Ben K. +2" (WP-211 D1); empty for none. */
export function useOwnerSummary(): (owners: ProjectOwner[] | undefined) => string {
  const { t } = useTranslation()
  return (owners = []) => {
    const names = owners.slice(0, NAMED).map((o) => o.name)
    const more = owners.length - names.length
    return [names.join(", "), more > 0 ? t("owners.more", { count: more }) : ""].filter(Boolean).join(" ")
  }
}
