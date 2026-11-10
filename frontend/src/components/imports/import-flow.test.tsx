import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { importOntology, importProfile, importVocabulary } from "@/api/app/sdk.gen"
import { ImportFlow } from "@/components/imports/import-flow"
import type { ImportKind } from "@/hooks/use-import"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ importVocabulary: vi.fn(), importOntology: vi.fn(), importProfile: vi.fn() }))

const REPORT = { ontology: "https://example.org/kur", classes: 30, detected_namespace: "https://example.org/kur/" }

function setup(kind: ImportKind = "ontology") {
  const onImported = vi.fn()
  renderWithProviders(<ImportFlow kind={kind} onImported={onImported} />)
  const file = new File(["@prefix x: <y> ."], "KuR Ontologie.ttl", { type: "text/turtle" })
  fireEvent.change(screen.getByLabelText("File"), { target: { files: [file] } })
  return { onImported, file }
}

const body = (fn: typeof importOntology, call = 0) => vi.mocked(fn).mock.calls[call][0].body

beforeEach(() => {
  vi.mocked(importOntology).mockReset()
})

describe("ImportFlow", () => {
  it("suggests a slug from the file name", () => {
    setup()
    expect(screen.getByLabelText("Short name (slug)")).toHaveValue("kur-ontologie")
  })

  it("asks the ADR-0020 questions for ontologies", () => {
    setup("ontology")
    expect(screen.queryByText("Whose work is it?")).toBeNull()
    fireEvent.click(screen.getByRole("radio", { name: /Editable/ }))
    expect(screen.getByText("Whose work is it?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: /Reuse as a new work/ }))
    expect(screen.getByRole("radio", { name: /conserFAIRy namespace/ })).toBeChecked()
    expect(screen.queryByLabelText("Namespace for new elements")).toBeNull()
    fireEvent.click(screen.getByRole("radio", { name: "Own namespace" }))
    expect(screen.getByLabelText("Namespace for new elements")).toBeInTheDocument()
  })

  it("offers no reuse for vocabularies and no namespace for profiles", () => {
    setup("vocabulary")
    fireEvent.click(screen.getByRole("radio", { name: /Editable/ }))
    expect(screen.queryByText("Whose work is it?")).toBeNull()
    expect(screen.getByLabelText("Namespace for new elements")).toBeInTheDocument()
  })

  it("asks no namespace for profiles", () => {
    setup("profile")
    fireEvent.click(screen.getByRole("radio", { name: /Editable/ }))
    expect(screen.queryByLabelText("Namespace for new elements")).toBeNull()
  })

  it("checks first, then imports", async () => {
    vi.mocked(importOntology)
      .mockResolvedValueOnce({ data: { project: null, report: REPORT } } as never)
      .mockResolvedValueOnce({ data: { project: projectFixture(), report: REPORT } } as never)
    const { onImported, file } = setup()
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByText("Classes")).toBeInTheDocument()
    expect(body(importOntology)).toEqual({ file, slug: "kur-ontologie", visibility: "private", dry_run: true, mode: "frozen", namespace: undefined })
    fireEvent.click(screen.getByRole("button", { name: "Import" }))
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(expect.objectContaining({ project: projectFixture() })))
    expect(body(importOntology, 1).dry_run).toBe(false)
  })

  it("fills the detected namespace for continued imports and requires a new check after a change", async () => {
    vi.mocked(importOntology).mockResolvedValue({ data: { project: null, report: REPORT } } as never)
    setup()
    fireEvent.click(screen.getByRole("radio", { name: /Editable/ }))
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    await screen.findByText("Classes")
    expect(screen.getByLabelText("Namespace for new elements")).toHaveValue("https://example.org/kur/")
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "kur-two" } })
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull()
    expect(screen.getByRole("button", { name: "Check file" })).toBeEnabled()
  })

  it("shows the backend message when the import is refused", async () => {
    vi.mocked(importProfile).mockRejectedValue({ detail: "Import the ontology first.", errors: ["No ontology project with the IRI x"] })
    setup("profile")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Import the ontology first.")
    expect(alert).toHaveTextContent("No ontology project with the IRI x")
  })

  it("shows a generic message for non-JSON errors (e.g. 413 from a proxy)", async () => {
    vi.mocked(importVocabulary).mockRejectedValue("<html>413 Request Entity Too Large</html>")
    setup("vocabulary")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.")
    expect(screen.queryByText(/<html>/)).toBeNull()
  })

  it("shows validation errors of fields without an input in the alert", async () => {
    vi.mocked(importVocabulary).mockRejectedValue({ detail: [{ loc: ["form", "visibility"], msg: "Input should be 'private' or 'public'" }] })
    setup("vocabulary")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Input should be 'private' or 'public'")
  })

  it("shows a taken slug at the slug input (Q39)", async () => {
    vi.mocked(importVocabulary).mockRejectedValue({ detail: "Slug 'voc' is already taken.", field: "slug" })
    setup("vocabulary")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByText("Slug 'voc' is already taken.")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })
})
