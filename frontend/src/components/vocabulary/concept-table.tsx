import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LangText } from "@/components/values/lang-text"
import { CONCEPT, useResourcePage } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import { notationOf } from "@/lib/resources"
import { labelOf, type Tree } from "@/lib/tree"

const PAGE_SIZE = 50

type Props = { slug: string; lang: string; tree?: Tree; onSelect: (localId: string) => void }
type LangMap = Record<string, string>

function Row({ concept, lang, tree, onSelect }: { concept: ResourceOut; lang: string; tree?: Tree; onSelect: (id: string) => void }) {
  const { t } = useTranslation()
  const id = concept.local_id ?? ""
  const broader = (concept.data.broader as { ref?: string } | undefined)?.ref
  return (
    <TableRow>
      <TableCell className="grid gap-0.5">
        <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onSelect(id)}>
          <LangText value={concept.data.prefLabel as LangMap} lang={lang} />
        </button>
        <span className="font-mono text-xs text-muted-foreground">{notationOf(concept)}</span>
      </TableCell>
      <TableCell>{broader ? (tree ? labelOf(tree, broader) : broader) : t("common.none")}</TableCell>
      <TableCell className="max-w-md truncate"><LangText value={concept.data.definition as LangMap | undefined} lang={lang} /></TableCell>
      <TableCell>{concept.status === "deprecated" ? <Badge variant="destructive">{t("resources.deprecated")}</Badge> : t("resources.active")}</TableCell>
    </TableRow>
  )
}

/** Terms page by page (server-side), fixed default columns of ADR-0012 (code as a secondary line, ADR-0023), label search, one display language. */
export function ConceptTable({ slug, lang, tree, onSelect }: Props) {
  const { t } = useTranslation()
  const [q, setQ] = useState("")
  const [offset, setOffset] = useState(0)
  const page = useResourcePage(slug, { type: CONCEPT, q, limit: PAGE_SIZE, offset })
  const count = page.data?.count ?? 0
  return (
    <div className="grid gap-2">
      <Input type="search" value={q} placeholder={t("resources.searchLabels")} aria-label={t("resources.searchLabels")} className="max-w-sm"
        onChange={(e) => { setQ(e.target.value); setOffset(0) }} />
      {page.error && <ProblemAlert problem={toProblem(page.error)} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("resources.prefLabel")}</TableHead>
            <TableHead>{t("resources.broader")}</TableHead>
            <TableHead>{t("resources.definition")}</TableHead>
            <TableHead>{t("resources.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.data?.items.map((concept) => <Row key={concept.local_id} concept={concept} lang={lang} tree={tree} onSelect={onSelect} />)}
        </TableBody>
      </Table>
      {page.data && count === 0 && <p className="text-sm text-muted-foreground">{t("resources.empty")}</p>}
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {t("resources.range", { from: count ? offset + 1 : 0, to: Math.min(offset + PAGE_SIZE, count), count })}
        </span>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{t("resources.previous")}</Button>
          <Button size="sm" variant="outline" disabled={offset + PAGE_SIZE >= count} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("resources.next")}</Button>
        </div>
      </div>
    </div>
  )
}
