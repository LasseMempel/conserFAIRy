import { act, fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  conceptAncestors, conceptChildren, getConcept, listSources, searchConcepts, sourceRoots,
} from "@/api/app/sdk.gen"
import type { Binding, ConceptValue } from "@/components/vocabulary-picker/types"
import { VocabularyPicker } from "@/components/vocabulary-picker/vocabulary-picker"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({
  listSources: vi.fn(), searchConcepts: vi.fn(), sourceRoots: vi.fn(), conceptChildren: vi.fn(), conceptAncestors: vi.fn(), getConcept: vi.fn(),
}))

const SCHEME = "https://example.org/thes"
const BRANCH = "https://example.org/thes/damage"
const ref = (id: string, label: string, hasChildren = false) => ({
  uri: `https://example.org/thes/${id}`, labels: { de: label, en: label }, notation: id.toUpperCase(), scheme: SCHEME, has_children: hasChildren,
})
const SOURCE = { id: 7, kind: "internal", title: { en: "Thesaurus" }, scheme_uri: SCHEME + "/", project: "thes", license: null, capabilities: [] }

function setup(bindings: Binding[], value?: ConceptValue) {
  const onChange = vi.fn()
  renderWithProviders(<VocabularyPicker id="f" value={value} onChange={onChange} bindings={bindings} />)
  return onChange
}

async function openPicker() {
  fireEvent.click(await screen.findByRole("button", { name: "Choose a term…" }))
}

beforeEach(() => {
  vi.mocked(listSources).mockResolvedValue({ data: [SOURCE] } as never)
  vi.mocked(searchConcepts).mockResolvedValue({ data: [ref("korrosion", "Korrosion", true), ref("lochfrass", "Lochfraß")] } as never)
  vi.mocked(conceptAncestors).mockResolvedValue({ data: [ref("damage", "Schaden")] } as never)
  vi.mocked(getConcept).mockImplementation(async (options) => {
    const uri = options.query?.uri
    if (uri === BRANCH) return { data: ref("damage", "Schaden", true) } as never
    if (uri === "https://example.org/thes/lochfrass") return { data: ref("lochfrass", "Lochfraß") } as never
    throw { detail: "Not found" }
  })
  vi.mocked(conceptChildren).mockResolvedValue({ data: [ref("korrosion", "Korrosion", true), ref("riss", "Riss")] } as never)
  vi.mocked(sourceRoots).mockResolvedValue({ data: [ref("top", "Oberbegriff", true)] } as never)
})

describe("VocabularyPicker search", () => {
  it("waits for two characters and debounces", async () => {
    setup([{ scheme: SCHEME, roots: [BRANCH] }])
    await openPicker()
    const input = await screen.findByPlaceholderText("Search labels…")
    fireEvent.change(input, { target: { value: "K" } })
    expect(screen.getByText("Type at least 2 characters.")).toBeInTheDocument()
    fireEvent.change(input, { target: { value: "Ko" } })
    fireEvent.change(input, { target: { value: "Kor" } })
    fireEvent.change(input, { target: { value: "Korr" } })
    expect(await screen.findByText("Lochfraß")).toBeInTheDocument()
    expect(searchConcepts).toHaveBeenCalledTimes(1)
    expect(vi.mocked(searchConcepts).mock.calls[0][0]).toMatchObject({
      path: { source_id: 7 }, query: { q: "Korr", scheme: SCHEME, roots: [BRANCH], lang: "en", limit: 20 },
    })
  })

  it("stores URI and label of a picked concept", async () => {
    const onChange = setup([{ scheme: SCHEME }])
    await openPicker()
    fireEvent.change(await screen.findByPlaceholderText("Search labels…"), { target: { value: "Loch" } })
    fireEvent.click(await screen.findByText("Lochfraß"))
    expect(onChange).toHaveBeenCalledWith({ uri: "https://example.org/thes/lochfrass", label: { de: "Lochfraß", en: "Lochfraß" } })
  })

  it("selects with the keyboard and skips non-leaf concepts for leaf bindings", async () => {
    const onChange = setup([{ scheme: SCHEME, select: "leaf" }])
    await openPicker()
    const input = await screen.findByPlaceholderText("Search labels…")
    fireEvent.change(input, { target: { value: "Korr" } })
    await screen.findByText("Lochfraß")
    expect(screen.getByRole("option", { name: /Korrosion/ })).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(screen.getByRole("option", { name: /Korrosion/ }))
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.keyDown(input, { key: "Enter" })
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ uri: "https://example.org/thes/lochfrass" }))
  })
})

describe("VocabularyPicker browse", () => {
  it("starts at the binding roots and loads children on expand; leaf rule applies", async () => {
    const onChange = setup([{ scheme: SCHEME, roots: [BRANCH], select: "leaf" }])
    await openPicker()
    fireEvent.click(screen.getByRole("button", { name: "Browse" }))
    expect(await screen.findByRole("button", { name: "Schaden" })).toBeDisabled()
    expect(sourceRoots).not.toHaveBeenCalled()
    expect(conceptChildren).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Expand" }))
    expect(await screen.findByRole("button", { name: "Riss" })).toBeEnabled()
    expect(vi.mocked(conceptChildren).mock.calls[0][0]).toMatchObject({ query: { uri: BRANCH } })
    fireEvent.click(screen.getByRole("button", { name: "Riss" }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ uri: "https://example.org/thes/riss" }))
  })

  it("uses the source roots when the binding has none", async () => {
    setup([{ scheme: SCHEME }])
    await openPicker()
    fireEvent.click(screen.getByRole("button", { name: "Browse" }))
    expect(await screen.findByRole("button", { name: "Oberbegriff" })).toBeInTheDocument()
  })
})

describe("VocabularyPicker manual URI and free text", () => {
  async function enterUri(uri: string) {
    await openPicker()
    fireEvent.click(screen.getByRole("button", { name: "Enter a web address" }))
    fireEvent.change(screen.getByLabelText("Web address of the term"), { target: { value: uri } })
    fireEvent.click(screen.getByRole("button", { name: "Use this address" }))
  }

  it("resolves a known URI to its label", async () => {
    const onChange = setup([{ scheme: SCHEME }])
    await enterUri("https://example.org/thes/lochfrass")
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ label: { de: "Lochfraß", en: "Lochfraß" } })))
  })

  it("marks an unknown URI as unverified", async () => {
    const onChange = setup([{ scheme: SCHEME }])
    await enterUri("https://elsewhere.org/x")
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ uri: "https://elsewhere.org/x", unverified: true }))
  })

  it("rejects other schemes", async () => {
    const onChange = setup([{ scheme: SCHEME }])
    await enterUri("ftp://x")
    expect(screen.getByText("Enter a web address starting with http:// or https://.")).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it("hides manual URIs when no binding allows them, but keeps free text", async () => {
    const onChange = setup([{ scheme: SCHEME, allow_manual: false }])
    await openPicker()
    expect(screen.queryByRole("button", { name: "Enter a web address" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Own wording" }))
    fireEvent.change(screen.getByLabelText("Own wording"), { target: { value: "Korrosion an Bronze" } })
    fireEvent.click(screen.getByRole("button", { name: "Use text" }))
    expect(onChange).toHaveBeenCalledWith({ text: "Korrosion an Bronze", lang: "en" })
  })
})

describe("VocabularyPicker sources and display", () => {
  it("resolves a binding by an explicit source id", async () => {
    vi.mocked(listSources).mockResolvedValue({ data: [{ ...SOURCE, id: 9, scheme_uri: "https://other.org/s" }, SOURCE] } as never)
    setup([{ scheme: "https://other.org/s", source: 7 }])
    await openPicker()
    fireEvent.change(await screen.findByPlaceholderText("Search labels…"), { target: { value: "Loch" } })
    await screen.findByText("Lochfraß")
    expect(vi.mocked(searchConcepts).mock.calls[0][0]).toMatchObject({ path: { source_id: 7 } })
  })

  it("without a matching source only URI and free text remain", async () => {
    vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
    setup([{ scheme: "https://nowhere.org/s" }])
    expect(await screen.findByText("This vocabulary is not available here: enter a web address or your own wording.")).toBeInTheDocument()
    await openPicker()
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull()
    expect(screen.getByRole("button", { name: "Enter a web address" })).toBeInTheDocument()
  })

  it("shows a picked value with its path and the URI on hover", async () => {
    setup([{ scheme: SCHEME }], { uri: "https://example.org/thes/lochfrass", label: { de: "Lochfraß" } })
    expect(screen.getByText("Lochfraß")).toBeInTheDocument()
    expect(await screen.findByText("Schaden")).toBeInTheDocument()
    await act(async () => {
      fireEvent.focus(screen.getByText("Lochfraß").closest("[tabindex]")!)
    })
    expect((await screen.findAllByText("https://example.org/thes/lochfrass")).length).toBeGreaterThan(0)
  })

  it("marks unverified URIs and free text", () => {
    setup([{ scheme: SCHEME }], { uri: "https://elsewhere.org/x", unverified: true })
    expect(screen.getByText("not checked")).toBeInTheDocument()
  })

  it("marks free text and can clear the value", () => {
    const onChange = setup([], { text: "Rost", lang: "de" })
    expect(screen.getByText("own wording")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Clear" }))
    expect(onChange).toHaveBeenCalledWith(undefined)
  })
})
