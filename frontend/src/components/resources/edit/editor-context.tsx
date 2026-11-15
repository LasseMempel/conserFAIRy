import type { ReactNode } from "react"
import type { FieldContext } from "@/components/resources/edit/field-input"
import { EditorContext, useEditor, type Editor } from "@/components/resources/edit/use-editor"

type ProviderProps = Omit<Editor, "refs"> & { children: ReactNode }

/** The resource editor's shared values for everything below (`useEditor`); `refs` is the field context's handler. */
export function EditorProvider({ slug, context, terms, builtOn, children }: ProviderProps) {
  return (
    <EditorContext.Provider value={{ slug, context, refs: context.refs, terms, builtOn }}>
      {children}
    </EditorContext.Provider>
  )
}

/** The enclosing editor with some field-context values replaced (the entry being edited, the stored property of a reverse name). */
export function FieldScope({ override, children }: { override: Partial<FieldContext>; children: ReactNode }) {
  const editor = useEditor()
  return (
    <EditorProvider {...editor} context={{ ...editor.context, ...override }}>
      {children}
    </EditorProvider>
  )
}
