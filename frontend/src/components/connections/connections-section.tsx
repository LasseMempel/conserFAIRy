import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import type { ConnectionEntry, ConnectionGroup } from "@/api/app/types.gen"
import { Button } from "@/components/ui/button"
import { useConnections, type ConnectionsTarget } from "@/hooks/use-connections"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { pickLang } from "@/lib/lang"

/** Entries shown per group before "Show all". */
export const SHOWN = 5
const PAGES = { term: "concepts", class: "classes", property: "properties" } as const
/** Relations whose plain words only fit when records link (a term's `seeAlso` is "See also", not "the same thing"). */
const RECORD_ONLY = ["sameAs", "seeAlso"]

function pageOf(entry: ConnectionEntry): string {
  if (entry.kind === "record") return `/p/${entry.slug}/records/${entry.local_id}`
  return `/p/${entry.slug}/${PAGES[entry.kind]}?${new URLSearchParams({ item: entry.local_id })}`
}

/** The group's heading in plain words ("The same thing · 2 records", "Used in 12 records") and, for a field, its name. */
function useGroupTitle(): (group: ConnectionGroup) => { title: string; detail: string | null } {
  const { t, i18n } = useTranslation()
  const propertyLabel = usePropertyLabel()
  return (group) => {
    const kind = group.entries[0]?.kind ?? "record"
    const key = `connections.relations.${group.name}`
    const plain =
      !group.inverse && group.name && i18n.exists(key) && (kind === "record" || !RECORD_ONLY.includes(group.name))
    if (plain)
      return { title: `${t(key as never)} · ${t(`connections.count.${kind}`, { count: group.total })}`, detail: null }
    const name = group.name ? propertyLabel(group.name) : pickLang(group.label, i18n.language)?.text
    return {
      title: t(`connections.usedIn.${kind}`, { count: group.total }),
      detail: name ? t("connections.as", { name }) : null,
    }
  }
}

function GroupView({ group, title, detail }: { group: ConnectionGroup; title: string; detail: string | null }) {
  const { t, i18n } = useTranslation()
  const [all, setAll] = useState(false)
  const shown = all ? group.entries : group.entries.slice(0, SHOWN)
  const hidden = group.total - group.entries.length
  return (
    <div role="group" aria-label={title} className="grid gap-1">
      <h3 className="text-sm font-medium">
        {title}
        {detail && <span className="ml-2 font-normal text-muted-foreground">{detail}</span>}
      </h3>
      <ul className="grid gap-1 text-sm">
        {shown.map((entry) => (
          <li key={`${entry.slug}/${entry.local_id}`} className="flex flex-wrap items-baseline gap-2">
            <Link to={pageOf(entry)} className="underline underline-offset-2">
              {entry.label}
            </Link>
            <span className="text-xs text-muted-foreground">{pickLang(entry.project_title, i18n.language)?.text}</span>
          </li>
        ))}
      </ul>
      {!all && group.entries.length > SHOWN && (
        <Button type="button" size="sm" variant="link" className="justify-self-start px-0" onClick={() => setAll(true)}>
          {t("connections.showAll", { count: group.total })}
        </Button>
      )}
      {(all || group.entries.length <= SHOWN) && hidden > 0 && (
        <p className="text-xs text-muted-foreground">{t("connections.notListed", { count: hidden })}</p>
      )}
    </div>
  )
}

/**
 * "Connections" (ADR-0028 § 12, WP-162): read-only, what other projects the viewer may read link to this entry, one group per
 * relation; hidden while nothing links to it.
 */
export function ConnectionsSection({ slug, entry }: { slug: string; entry: ConnectionsTarget }) {
  const { t } = useTranslation()
  const connections = useConnections(slug, entry)
  const titleOf = useGroupTitle()
  const groups = connections.data?.groups ?? []
  if (groups.length === 0) return null
  return (
    <section aria-labelledby="connections-h" className="grid gap-3">
      <div className="grid gap-1">
        <h2 id="connections-h" className="text-lg font-semibold">
          {t("connections.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("connections.hint")}</p>
      </div>
      {groups.map((group) => (
        <GroupView key={`${group.property}:${group.inverse}`} group={group} {...titleOf(group)} />
      ))}
    </section>
  )
}
