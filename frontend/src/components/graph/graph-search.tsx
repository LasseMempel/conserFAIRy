import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import type { FocusNode } from "@/lib/graph-focus"

const LIMIT = 20

/** The search box above a graph: the caller finds the hits for the text (`onQuery`), Enter or a pick jumps to one. `hits`: none
 * while still searching. */
export function SearchBox({
  query,
  onQuery,
  hits,
  onPick,
}: {
  query: string
  onQuery: (text: string) => void
  hits: FocusNode[] | undefined
  onPick: (id: string) => void
}) {
  const { t } = useTranslation()
  const pick = (id: string) => {
    onQuery("")
    onPick(id)
  }
  return (
    <Command
      label={t("graph.search")}
      shouldFilter={false}
      className="relative w-64 overflow-visible bg-transparent p-0"
    >
      <CommandInput value={query} onValueChange={onQuery} placeholder={t("graph.searchPlaceholder")} />
      {query.trim() && hits && (
        <CommandList className="absolute top-full z-10 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
          <CommandEmpty>{t("graph.noHits")}</CommandEmpty>
          {hits.slice(0, LIMIT).map((node) => (
            <CommandItem key={node.id} value={node.id} onSelect={() => pick(node.id)}>
              <span className="truncate">{node.label}</span>
            </CommandItem>
          ))}
        </CommandList>
      )}
    </Command>
  )
}

/** Search over node labels (WP-178 D2: the nodes the caller passes, no server search); Enter or a pick jumps to the node. */
export function GraphSearch({ nodes, onPick }: { nodes: FocusNode[]; onPick: (id: string) => void }) {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const hits = nodes.filter((n) => n.label.toLowerCase().includes(needle))
  return <SearchBox query={query} onQuery={setQuery} hits={hits} onPick={onPick} />
}
