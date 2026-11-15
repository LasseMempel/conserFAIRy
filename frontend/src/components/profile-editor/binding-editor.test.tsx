import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { SourceOut } from "@/api/app/types.gen"
import { BindingEditor } from "@/components/profile-editor/binding-editor"
import { DesignerContext, type DesignerState } from "@/components/profile-editor/designer-context"
import type { Binding } from "@/components/vocabulary-picker/types"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const SCHEME = "https://example.org/voc/scheme"
const source = (id: number, title: string, scheme = SCHEME, published = true): SourceOut =>
  ({
    id,
    kind: "internal",
    title: { en: title },
    scheme_uri: scheme,
    project: `p${id}`,
    license: null,
    published,
    capabilities: [],
  }) as SourceOut

function render(
  sources: SourceOut[],
  binding: Binding = { scheme: "https://example.org/other", roots: [], select: "any", allow_manual: true }
) {
  const onChange = vi.fn()
  const state = {
    sources,
    draft: {},
    editable: true,
    widgets: {},
    selected: null,
    select: vi.fn(),
    change: vi.fn(),
    labelOf: () => "",
  }
  renderWithProviders(
    <DesignerContext.Provider value={state as unknown as DesignerState}>
      <BindingEditor bindings={[binding]} onChange={onChange} disabled={false} />
    </DesignerContext.Provider>
  )
  return onChange
}

function edit(sources: SourceOut[], pick: string) {
  const onChange = render(sources)
  fireEvent.pointerDown(screen.getByRole("combobox", { name: "Terms from" }), {
    button: 0,
    ctrlKey: false,
    pointerType: "mouse",
  })
  fireEvent.click(screen.getByRole("option", { name: pick }))
  return onChange.mock.calls[0][0][0] as Binding
}

describe("BindingEditor (WP-072 D6)", () => {
  it("stores only the scheme when one vocabulary has it", () => {
    expect(edit([source(1, "Thesaurus"), source(2, "Other", "https://example.org/other")], "Thesaurus")).toEqual(
      expect.objectContaining({ scheme: SCHEME, source: null })
    )
  })

  it("stores the picked vocabulary when copies share the scheme", () => {
    expect(edit([source(1, "Thesaurus"), source(2, "Thesaurus copy")], "Thesaurus copy")).toEqual(
      expect.objectContaining({ scheme: SCHEME, source: 2 })
    )
  })
})

describe("BindingEditor: unpublished vocabularies (WP-097)", () => {
  it("marks a vocabulary without a published version and explains it once picked", () => {
    const draft = source(3, "Draft thesaurus", "https://example.org/draft", false)
    render([source(1, "Thesaurus"), draft], {
      scheme: "https://example.org/draft",
      roots: [],
      select: "any",
      allow_manual: true,
    })
    expect(
      screen.getByText(/forms find terms of this vocabulary only once a version of it is published/)
    ).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Terms from" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    expect(screen.getByRole("option", { name: /Draft thesaurus.*not published yet/ })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "Thesaurus" })).toBeInTheDocument()
  })
})
