import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import type { FocusNode } from "@/lib/graph-focus"

const LIMIT = 20

/** Search over node labels (WP-178 D2: the nodes the caller passes, no server search); Enter or a pick jumps to the node. */
export function GraphSearch({ nodes, onPick }: { nodes: FocusNode[]; onPick: (id: string) => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const hits = needle ? nodes.filter((n) => n.label.toLowerCase().includes(needle)).slice(0, LIMIT) : []
  const pick = (id: string) => {
    setQuery("")
    onPick(id)
  }
  return (
    <Command
      label={t("graph.search")}
      shouldFilter={false}
      className="relative w-64 overflow-visible bg-transparent p-0"
    >
      <CommandInput value={query} onValueChange={setQuery} placeholder={t("graph.searchPlaceholder")} />
      {needle && (
        <CommandList className="absolute top-full z-10 mt-1 w-full rounded-md border bg-popover p-1 shadow-md">
          <CommandEmpty>{t("graph.noHits")}</CommandEmpty>
          {hits.map((node) => (
            <CommandItem key={node.id} value={node.id} onSelect={() => pick(node.id)}>
              <span className="truncate">{node.label}</span>
            </CommandItem>
          ))}
        </CommandList>
      )}
    </Command>
  )
}
