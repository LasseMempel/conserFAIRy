import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { EditorProvider, FieldScope } from "@/components/resources/edit/editor-context"
import { useEditor, useTerms } from "@/components/resources/edit/use-editor"
import { renderInEditor } from "@/test/render"

function Shows() {
  const { slug, context } = useEditor()
  return <p>{`${slug} ${context.languages.join(",")} ${context.self}`}</p>
}

function NeedsTerms() {
  useTerms()
  return null
}

describe("editor context", () => {
  it("useEditor outside a provider throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    expect(() => render(<Shows />)).toThrow(/EditorProvider/)
  })

  it("useTerms throws in an editor without term classes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const context = { languages: ["de"], refs: { label: () => null, open: () => {} }, self: null }
    const ui = (
      <EditorProvider slug="test" context={context}>
        <NeedsTerms />
      </EditorProvider>
    )
    expect(() => render(ui)).toThrow(/term classes/)
  })

  it("FieldScope replaces only the given field-context values", () => {
    renderInEditor(
      <FieldScope override={{ self: "E1" }}>
        <Shows />
      </FieldScope>
    )
    expect(screen.getByText("test de,en E1")).toBeInTheDocument()
  })
})
