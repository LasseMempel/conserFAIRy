import { createContext, useContext } from "react"
import type { FieldContext } from "@/components/resources/edit/field-input"
import type { RefHandler } from "@/components/resources/property-value"
import type { TermClasses } from "@/hooks/use-term-classes"
import type { BuiltOn } from "@/hooks/use-reuse"

/**
 * What every level of the resource editor shares (WP-153): the project, the inputs' field context (`refs` is its handler), the term
 * classes of an ontology and the data models it builds on. Vocabulary table and header form have neither terms nor `builtOn`.
 * Provided by `EditorProvider` (`editor-context.tsx`).
 */
export type Editor = { slug: string; context: FieldContext; refs: RefHandler; terms?: TermClasses; builtOn?: BuiltOn }

export const EditorContext = createContext<Editor | null>(null)

export function useEditor(): Editor {
  const editor = useContext(EditorContext)
  if (!editor) throw new Error("resource editor inputs must be rendered inside an EditorProvider")
  return editor
}

/** The term classes of the enclosing ontology editor; the plain-language inputs of classes and properties need them (WP-124). */
export function useTerms(): TermClasses {
  const { terms } = useEditor()
  if (!terms) throw new Error("class and property inputs need the term classes of an ontology editor")
  return terms
}
