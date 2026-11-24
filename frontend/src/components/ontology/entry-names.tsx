import { Fragment } from "react"
import { useTranslation } from "react-i18next"
import { Badge } from "@/components/ui/badge"
import type { EntryName } from "@/lib/entry-names"

/** The parents of an entry in a table cell (WP-129): own ones open their entry, built-on ones are plain names, others carry an
 * "outside" badge; never an address (ADR-0023). */
export function EntryNames({ names, onOpen }: { names: EntryName[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation()
  if (!names.length) return <span className="text-muted-foreground">{t("common.none")}</span>
  return (
    <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
      {names.map((name, index) => (
        <Fragment key={name.id}>
          {index > 0 && <span aria-hidden>,</span>}
          {name.place === "own" ? (
            <button
              type="button"
              className="text-left underline-offset-2 hover:underline"
              onClick={() => onOpen(name.id)}
            >
              {name.label}
            </button>
          ) : (
            <span>{name.label}</span>
          )}
          {name.place === "outside" && <Badge variant="outline">{t("ontology.table.outside")}</Badge>}
        </Fragment>
      ))}
    </span>
  )
}
