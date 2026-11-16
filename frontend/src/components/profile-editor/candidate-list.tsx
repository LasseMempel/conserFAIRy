import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PropertyCandidateOut } from "@/api/app/types.gen"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { pickLang } from "@/lib/lang"

/** The properties a field may record, in plain words (label, definition; never web addresses), with a search box over both. */
export function CandidateList({
  candidates,
  isFull,
  isUsed,
  onPick,
}: {
  candidates: PropertyCandidateOut[]
  isFull: (c: PropertyCandidateOut) => boolean
  isUsed: (c: PropertyCandidateOut) => boolean
  onPick: (c: PropertyCandidateOut) => void
}) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState("")
  const text = (map: Record<string, string> | undefined) => pickLang(map, i18n.language)?.text
  const labelOf = (c: PropertyCandidateOut) => text(c.label) ?? t("designer.unnamed")
  const needle = search.trim().toLocaleLowerCase(i18n.language)
  const visible = candidates.filter(
    (c) => !needle || `${labelOf(c)} ${text(c.definition) ?? ""}`.toLocaleLowerCase(i18n.language).includes(needle)
  )
  return (
    <>
      <Input
        type="search"
        aria-label={t("designer.searchFields")}
        placeholder={t("designer.searchFields")}
        value={search}
        maxLength={200}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!visible.length && <p className="text-sm text-muted-foreground">{t("designer.noCandidates")}</p>}
      <ul className="grid gap-1" aria-label={t("designer.addTitle")}>
        {visible.map((c) => (
          <li key={c.uri}>
            <button
              type="button"
              disabled={isFull(c)}
              onClick={() => onPick(c)}
              className="grid w-full gap-0.5 rounded-md border p-2 text-left hover:bg-accent disabled:opacity-60 disabled:hover:bg-transparent"
            >
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {labelOf(c)}
                {isUsed(c) && <Badge variant="secondary">{t("designer.alreadyUsed")}</Badge>}
              </span>
              {text(c.definition) && (
                <span className="line-clamp-2 text-xs text-muted-foreground">{text(c.definition)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
