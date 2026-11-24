import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { BuiltOn } from "@/hooks/use-reuse"
import type { NameSources } from "@/lib/entry-names"
import { labelOf, type Tree } from "@/lib/tree"

/** The sources of plain names (WP-129): the project's entries in `tree`, the elements of the data models it builds on. */
export function useNameSources(tree: Tree | undefined, builtOn: BuiltOn): NameSources {
  const { i18n } = useTranslation()
  const lang = i18n.language.split("-")[0]
  const { elements } = builtOn
  return useMemo(() => {
    const byUri = new Map(elements.map((e) => [e.uri, e.label]))
    return {
      own: (id: string) => (tree?.nodes.has(id) ? labelOf(tree, id) : null),
      builtOn: (uri: string) => byUri.get(uri) ?? null,
      lang,
    }
  }, [tree, elements, lang])
}
