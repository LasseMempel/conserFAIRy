import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { importOntology, importProfile, importVocabulary, listOrganisations } from "@/api/app/sdk.gen"
import { ImportFlow } from "@/components/imports/import-flow"
import i18n from "@/i18n"
import type { ImportKind } from "@/hooks/use-import"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const REPORT = { ontology: "https://example.org/kur", classes: 30, detected_namespace: "https://example.org/kur/" }

function setup(kind: ImportKind = "ontology") {
  const onImported = vi.fn()
  renderWithProviders(<ImportFlow kind={kind} onImported={onImported} />)
  const file = new File(["@prefix x: <y> ."], "KuR Ontologie.ttl", { type: "text/turtle" })
  fireEvent.change(screen.getByLabelText("File"), { target: { files: [file] } })
  return { onImported, file }
}

const body = (fn: typeof importOntology, call = 0) => vi.mocked(fn).mock.calls[call][0].body
const vocabularyBody = (call = 0) => vi.mocked(importVocabulary).mock.calls[call][0].body
const advanced = () => fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
const NAMESPACE = "Web address prefix for new entries"

beforeEach(() => {
  vi.mocked(importOntology).mockReset()
  vi.mocked(listOrganisations).mockResolvedValue({ data: [] } as never)
})

describe("ImportFlow", () => {
  it("asks one plain question with the recommended answer preselected; no technical words (ADR-0023 A4)", () => {
    const { container } = renderWithProviders(<ImportFlow kind="ontology" onImported={vi.fn()} />)
    expect(screen.getByRole("radio", { name: /^No, keep it as published \(recommended\)/ })).toBeChecked()
    expect(screen.queryByLabelText("Short name")).toBeNull()
    expect(container).not.toHaveTextContent(/slug|[Nn]amespace|URI|SKOS|OWL|SHACL|RDF|Turtle/)
  })

  it("suggests a short name from the file name (under Advanced)", () => {
    setup()
    advanced()
    expect(screen.getByLabelText("Short name")).toHaveValue("kur-ontologie")
  })

  it("asks the ADR-0020 questions for ontologies", () => {
    setup("ontology")
    expect(screen.queryByText("Whose work is it?")).toBeNull()
    fireEvent.click(screen.getByRole("radio", { name: /^Yes, keep working on it here/ }))
    expect(screen.getByText("Whose work is it?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: /Reuse as a new work/ }))
    advanced()
    expect(screen.getByRole("radio", { name: /conserFAIRy web addresses/ })).toBeChecked()
    expect(screen.queryByLabelText(NAMESPACE)).toBeNull()
    fireEvent.click(screen.getByRole("radio", { name: "Own web address prefix" }))
    expect(screen.getByLabelText(NAMESPACE)).toBeInTheDocument()
  })

  it("offers no reuse for vocabularies and no namespace for profiles", () => {
    setup("vocabulary")
    fireEvent.click(screen.getByRole("radio", { name: /^Yes, keep working on it here/ }))
    expect(screen.queryByText("Whose work is it?")).toBeNull()
    advanced()
    expect(screen.getByLabelText(NAMESPACE)).toBeInTheDocument()
  })

  it("asks no namespace for profiles", () => {
    setup("profile")
    fireEvent.click(screen.getByRole("radio", { name: /^Yes, keep working on it here/ }))
    advanced()
    expect(screen.queryByLabelText(NAMESPACE)).toBeNull()
  })

  it("checks first, then imports", async () => {
    vi.mocked(importOntology)
      .mockResolvedValueOnce({ data: { project: null, report: REPORT } } as never)
      .mockResolvedValueOnce({ data: { project: projectFixture(), report: REPORT } } as never)
    const { onImported, file } = setup()
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByText("Ready to import: 30 classes and 0 properties")).toBeInTheDocument()
    expect(screen.queryByText("Classes")).toBeNull() // the full report stays in the closed technical details
    expect(body(importOntology)).toEqual({
      file,
      slug: "kur-ontologie",
      visibility: "private",
      dry_run: true,
      mode: "frozen",
      namespace: undefined,
    })
    fireEvent.click(screen.getByRole("button", { name: "Import" }))
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(expect.objectContaining({ project: projectFixture() })))
    expect(body(importOntology, 1).dry_run).toBe(false)
  })

  it("names readable projects that already use the web addresses in plain words; the import stays possible (WP-072)", async () => {
    const warnings = [
      {
        code: "uri_overlap",
        project: "thesaurus",
        title: { en: "Conservation thesaurus" },
        uri: true,
        namespace: false,
        elements: 1024,
      },
    ]
    vi.mocked(importOntology).mockResolvedValue({ data: { project: null, report: { ...REPORT, warnings } } } as never)
    setup()
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    const report = await screen.findByRole("region", { name: "Import report" })
    expect(report).toHaveTextContent("Another project already uses these web addresses")
    expect(screen.getByRole("link", { name: "Conservation thesaurus" })).toHaveAttribute("href", "/p/thesaurus")
    expect(report).toHaveTextContent("same web address, 1024 entries with the same web address")
    expect(screen.getByText("Ready to import: 30 classes and 0 properties").parentElement).not.toHaveTextContent(
      /URI|[Nn]amespace|https?:/
    )
    expect(screen.getByRole("button", { name: "Import" })).toBeEnabled()
  })

  it("fills the detected namespace for continued imports and requires a new check after a change", async () => {
    vi.mocked(importOntology).mockResolvedValue({ data: { project: null, report: REPORT } } as never)
    setup()
    fireEvent.click(screen.getByRole("radio", { name: /^Yes, keep working on it here/ }))
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    await screen.findByText("Ready to import: 30 classes and 0 properties")
    advanced()
    expect(screen.getByLabelText(NAMESPACE)).toHaveValue("https://example.org/kur/")
    fireEvent.change(screen.getByLabelText("Short name"), { target: { value: "kur-two" } })
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull()
    expect(screen.getByRole("button", { name: "Check file" })).toBeEnabled()
  })

  it("refuses a file above the upload limit before uploading, with the server's sentence (WP-080)", () => {
    renderWithProviders(<ImportFlow kind="ontology" onImported={vi.fn()} />)
    const big = new File(["x"], "big.ttl", { type: "text/turtle" })
    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 })
    fireEvent.change(screen.getByLabelText("File"), { target: { files: [big] } })
    expect(screen.getByText("The file is larger than 10 MB.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Check file" })).toBeDisabled()
    expect(importOntology).not.toHaveBeenCalled()
    const fits = new File(["x"], "fits.ttl", { type: "text/turtle" })
    Object.defineProperty(fits, "size", { value: 9 * 1024 * 1024 })
    fireEvent.change(screen.getByLabelText("File"), { target: { files: [fits] } })
    expect(screen.queryByText("The file is larger than 10 MB.")).toBeNull()
    expect(screen.getByRole("button", { name: "Check file" })).toBeEnabled()
  })

  it("translates a throttled import (429) into plain words", async () => {
    vi.mocked(importOntology).mockRejectedValue({
      detail: "Too many requests; try again in 4 min.",
      code: "throttle.too_many",
      params: { minutes: 4 },
    })
    setup()
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many requests in a short time. Please try again in 4 min."
    )
  })

  it("shows the backend message when the import is refused", async () => {
    vi.mocked(importProfile).mockRejectedValue({
      detail: "Import the ontology first.",
      errors: ["No ontology project with the IRI x"],
    })
    setup("profile")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Import the ontology first.")
    expect(alert).toHaveTextContent("No ontology project with the IRI x")
  })

  it("offers only the formats of the kind and says what such a file is (W-4)", () => {
    renderWithProviders(<ImportFlow kind="vocabulary" onImported={vi.fn()} />)
    expect(screen.getByLabelText("File")).toHaveAttribute("accept", ".ttl,.jsonld,.rdf,.xml,.owl")
    expect(screen.getByText(/as thesaurus projects publish it/)).toBeInTheDocument()
    expect(screen.getByText(/list of terms in a spreadsheet/)).toBeInTheDocument()
  })

  it("explains a refused file type in a translated sentence (W-3)", async () => {
    vi.mocked(importVocabulary).mockRejectedValue({
      detail: "Unsupported file type.",
      code: "import.file_type",
      params: { allowed: ".json, .jsonld, .owl, .rdf, .ttl, .xml" },
      errors: ["Use one of: .json, .jsonld, .owl, .rdf, .ttl, .xml."],
      items: [
        {
          code: "import.file_type_hint",
          params: { allowed: ".json, .jsonld, .owl, .rdf, .ttl, .xml" },
          text: "Use one of: .json, .jsonld, .owl, .rdf, .ttl, .xml.",
        },
      ],
    })
    await i18n.changeLanguage("de")
    renderWithProviders(<ImportFlow kind="vocabulary" onImported={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Datei"), { target: { files: [new File(["a,b"], "begriffe.csv")] } })
    fireEvent.click(screen.getByRole("button", { name: "Datei prüfen" }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Diese Art von Datei kann hier nicht importiert werden.")
    expect(alert).toHaveTextContent("Wählen Sie eine Datei mit der Endung .json, .jsonld, .owl, .rdf, .ttl, .xml.")
    expect(alert).not.toHaveTextContent(/Unsupported|Use one of/)
  })

  it("names the term and the language of a duplicate preferred term; the web address only in the technical details (W-3)", async () => {
    const text = "https://example.org/hausliste/c prefLabel: more than one value in language 'de'"
    vi.mocked(importVocabulary).mockRejectedValue({
      detail: "Import rejected.",
      code: "import.rejected",
      params: {},
      errors: [text],
      items: [{ code: "skos.pref_label_twice", params: { label: { de: "Riss" }, lang: "de" }, text }],
    })
    await i18n.changeLanguage("de")
    renderWithProviders(<ImportFlow kind="vocabulary" onImported={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Datei"), { target: { files: [new File(["x"], "hausliste.ttl")] } })
    fireEvent.click(screen.getByRole("button", { name: "Datei prüfen" }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Der Begriff „Riss“ hat zwei Vorzugsbenennungen auf Deutsch.")
    for (const part of [alert.querySelector("[data-slot=alert-title]"), ...alert.querySelectorAll("li")]) {
      expect(part).not.toHaveTextContent(/https?:|\b[a-z]+:[A-Z]\w+|prefLabel/) // no web address or CURIE (ADR-0023)
    }
    fireEvent.click(screen.getByRole("button", { name: "Technische Details" }))
    expect(alert).toHaveTextContent(text)
  })

  it("shows a generic message for non-JSON errors (e.g. 413 from a proxy)", async () => {
    vi.mocked(importVocabulary).mockRejectedValue("<html>413 Request Entity Too Large</html>")
    setup("vocabulary")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.")
    expect(screen.queryByText(/<html>/)).toBeNull()
  })

  it("shows validation errors of fields without an input in the alert", async () => {
    vi.mocked(importVocabulary).mockRejectedValue({
      detail: [{ loc: ["form", "visibility"], msg: "Input should be 'private' or 'public'" }],
    })
    setup("vocabulary")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Input should be 'private' or 'public'")
  })

  it("shows a taken short name at its input, opening Advanced (Q39)", async () => {
    vi.mocked(importVocabulary).mockRejectedValue({ detail: "Slug 'voc' is already taken.", field: "slug" })
    setup("vocabulary")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByText("Slug 'voc' is already taken.")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("imports into one of the caller's organisations when chosen (WP-185)", async () => {
    vi.mocked(listOrganisations).mockResolvedValue({
      data: [{ segment: "werkstatt", name: { en: "Conservation workshop" }, identifiers: [], uri: "", role: "admin" }],
    } as never)
    vi.mocked(importVocabulary).mockResolvedValue({ data: { project: null, report: {} } } as never)
    setup("vocabulary")
    const choice = await screen.findByRole("combobox", { name: "Belongs to" })
    fireEvent.pointerDown(choice, { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "Conservation workshop" }))
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    await waitFor(() => expect(importVocabulary).toHaveBeenCalled())
    expect(vi.mocked(importVocabulary).mock.calls[0][0].body).toMatchObject({
      organisation: "werkstatt",
      dry_run: true,
    })
  })

  describe("addresses of continued own work (WP-222)", () => {
    const QUESTION = "Which web addresses should the entries have?"
    const CONSERFAIRY = /^Give everything conserFAIRy addresses \(recommended\)/
    const MOVES = [
      { old: "https://example.org/kur/a", notation: "b2c3d4" },
      { old: "https://example.org/kur/b", notation: "c3d4e5" },
    ]
    const editable = () => fireEvent.click(screen.getByRole("radio", { name: /^Yes, keep working on it here/ }))

    it("asks only for continued own work, conserFAIRy preselected; no technical words", () => {
      const { container } = renderWithProviders(<ImportFlow kind="ontology" onImported={vi.fn()} />)
      expect(screen.queryByText(QUESTION)).toBeNull()
      editable()
      expect(screen.getByText(QUESTION)).toBeInTheDocument()
      expect(screen.getByRole("radio", { name: CONSERFAIRY })).toBeChecked()
      expect(screen.getByText(/already published elsewhere\. They cannot be changed later/)).toBeInTheDocument()
      expect(container).not.toHaveTextContent(/slug|[Nn]amespace|URI|SKOS|OWL|SHACL|RDF|Turtle|https?:/)
      fireEvent.click(screen.getByRole("radio", { name: /Reuse as a new work/ }))
      expect(screen.queryByText(QUESTION)).toBeNull()
    })

    it("asks vocabularies too, never forms", () => {
      setup("vocabulary")
      editable()
      expect(screen.getByText(QUESTION)).toBeInTheDocument()
      cleanup()
      setup("profile")
      editable()
      expect(screen.queryByText(QUESTION)).toBeNull()
    })

    it("resets the answer when the mode changes", () => {
      setup("ontology")
      editable()
      fireEvent.click(screen.getByRole("radio", { name: /^Keep the file's addresses/ }))
      fireEvent.click(screen.getByRole("radio", { name: /Reuse as a new work/ }))
      fireEvent.click(screen.getByRole("radio", { name: /Continue my own work/ }))
      expect(screen.getByRole("radio", { name: CONSERFAIRY })).toBeChecked()
    })

    it("sends the answer in the check and the import; the note counts the moved entries", async () => {
      vi.mocked(importVocabulary).mockResolvedValue({
        data: { project: null, report: { concepts: 2, addresses: MOVES } },
      } as never)
      setup("vocabulary")
      editable()
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      expect(await screen.findByText(/In 2 entries the old address is kept as “same as”/)).toBeInTheDocument()
      expect(vocabularyBody().addresses).toBe("conserfairy")
      fireEvent.click(screen.getByRole("radio", { name: /^Keep the file's addresses/ }))
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      await waitFor(() => expect(importVocabulary).toHaveBeenCalledTimes(2))
      expect(vocabularyBody(1).addresses).toBe("file")
      fireEvent.click(await screen.findByRole("button", { name: "Import" }))
      await waitFor(() => expect(importVocabulary).toHaveBeenCalledTimes(3))
      expect(vocabularyBody(2)).toMatchObject({ addresses: "file", dry_run: false })
    })

    it("sends no addresses for frozen imports", async () => {
      vi.mocked(importOntology).mockResolvedValue({ data: { project: null, report: REPORT } } as never)
      setup("ontology")
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      await waitFor(() => expect(importOntology).toHaveBeenCalled())
      expect(body(importOntology).addresses).toBeUndefined()
    })

    it("shows old → new after an import that moved entries, then continues", async () => {
      const project = { ...projectFixture(), slug: "kur", effective_namespace: "https://conserfairy.example/kur/" }
      vi.mocked(importOntology)
        .mockResolvedValueOnce({ data: { project: null, report: { ...REPORT, addresses: MOVES } } } as never)
        .mockResolvedValueOnce({ data: { project, report: { ...REPORT, addresses: MOVES } } } as never)
      const { onImported } = setup("ontology")
      editable()
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      fireEvent.click(await screen.findByRole("button", { name: "Import" }))
      const section = await screen.findByRole("region", { name: "New addresses" })
      expect(section).toHaveTextContent("2 entries have a new conserFAIRy address.")
      expect(onImported).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole("button", { name: "Technical details" }))
      expect(section).toHaveTextContent("https://example.org/kur/ahttps://conserfairy.example/kur/b2c3d4")
      fireEvent.click(screen.getByRole("button", { name: "Continue" }))
      expect(onImported).toHaveBeenCalledWith(expect.objectContaining({ project }))
    })
  })

  describe("codes of entries moved to conserFAIRy addresses (WP-225)", () => {
    const QUESTION = "Which codes should the entries show?"
    const KEEP = /^Keep the file's codes \(recommended\)/
    const OWN = /^Use conserFAIRy codes too/
    const editable = () => fireEvent.click(screen.getByRole("radio", { name: /^Yes, keep working on it here/ }))

    it("asks vocabularies under conserFAIRy addresses only, keep preselected; reset with the addresses answer", () => {
      setup("vocabulary")
      expect(screen.queryByText(QUESTION)).toBeNull()
      editable()
      expect(screen.getByRole("radio", { name: KEEP })).toBeChecked()
      fireEvent.click(screen.getByRole("radio", { name: OWN }))
      fireEvent.click(screen.getByRole("radio", { name: /^Keep the file's addresses/ }))
      expect(screen.queryByText(QUESTION)).toBeNull()
      fireEvent.click(screen.getByRole("radio", { name: /^Give everything conserFAIRy addresses/ }))
      expect(screen.getByRole("radio", { name: KEEP })).toBeChecked()
      cleanup()
      setup("ontology")
      editable()
      expect(screen.queryByText(QUESTION)).toBeNull()
    })

    it("sends the answer only with conserFAIRy addresses", async () => {
      vi.mocked(importVocabulary).mockReset()
      vi.mocked(importVocabulary).mockResolvedValue({ data: { project: null, report: { concepts: 2 } } } as never)
      setup("vocabulary")
      editable()
      fireEvent.click(screen.getByRole("radio", { name: OWN }))
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      await waitFor(() => expect(importVocabulary).toHaveBeenCalledTimes(1))
      expect(vocabularyBody()).toMatchObject({ addresses: "conserfairy", codes: "conserfairy" })
      fireEvent.click(screen.getByRole("radio", { name: /^Keep the file's addresses/ }))
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      await waitFor(() => expect(importVocabulary).toHaveBeenCalledTimes(2))
      expect(vocabularyBody(1).codes).toBeUndefined()
    })

    it("names repeated and unusual codes in one plain line and recommends conserFAIRy codes", async () => {
      const codes = { kept: 3, repeated: ["x"], repeated_total: 2, unusual: ["Ä 1"], unusual_total: 1 }
      vi.mocked(importVocabulary).mockResolvedValue({
        data: { project: null, report: { concepts: 5, codes } },
      } as never)
      setup("vocabulary")
      editable()
      fireEvent.click(screen.getByRole("button", { name: "Check file" }))
      const line = await screen.findByText(/2 codes appear more than once in the file/)
      expect(line).toHaveTextContent("choose “Use conserFAIRy codes too”.")
      expect(line).toHaveTextContent("1 code contains unusual characters, such as spaces.")
    })
  })
})
