import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  addImport,
  addReusedElements,
  listProjects,
  listReleases,
  releaseClasses,
  releaseProperties,
  resourceTree,
} from "@/api/app/sdk.gen"
import { BasedOnField } from "@/components/ontology/based-on-field"
import type { BuiltOn } from "@/hooks/use-reuse"
import type { Ref } from "@/lib/resource-form"
import { buildTree } from "@/lib/tree"
import { projectFixture } from "@/test/fixtures"
import { renderInEditor } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

/** ADR-0023: no web addresses, CURIEs or CRM codes in the default view (the field and the dialog). */
const TECHNICAL = /https?:|\b[a-z]+:[A-Z]\w+|\b[EPS]\d+[a-z]?_|\bslug\b|[Nn]amespace|\bURI\b|SHACL|SKOS|OWL/

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const SCI = "http://www.cidoc-crm.org/extensions/crmsci/"
const entry = (uri: string, label: string, parents: string[] = [], definition = "") => ({
  uri,
  label: { en: label },
  definition: definition ? { en: definition } : {},
  parents,
})
const CRM_CLASSES = [
  entry(`${CRM}E1_CRM_Entity`, "CRM Entity"),
  entry(`${CRM}E77_Persistent_Item`, "Persistent Item", [`${CRM}E1_CRM_Entity`]),
  entry(`${CRM}E70_Thing`, "Thing", [`${CRM}E77_Persistent_Item`]),
  entry(`${CRM}E22_Human-Made_Object`, "Human-Made Object", [`${CRM}E70_Thing`], "Objects made by people."),
  entry(`${CRM}E7_Activity`, "Activity", [`${CRM}E1_CRM_Entity`], "Actions carried out on purpose, such as sampling."),
]
const SCI_CLASSES = [
  entry(`${SCI}S2_Sample_Taking`, "Sampling", [`${CRM}E7_Activity`], "Taking a sample from something."),
  entry(`${SCI}S13_Sample`, "Sample", [`${CRM}E70_Thing`, "https://unknown.example/X"]),
  entry(`${SCI}S1_Matter_Removal`, "Matter removal", [`${SCI}S2_Sample_Taking`]),
]
const IMPORT = { project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" } }
const project = (patch = {}) =>
  projectFixture({ slug: "mine", origin: "reused", title: { en: "My model" }, imports: [IMPORT], ...patch })
const OWN = [
  { local_id: "K1", label: "Restoration object", parent: null, status: "active" },
  { local_id: "K2", label: "Painting", parent: "K1", status: "active" },
]
const builtOn = { imports: [IMPORT], elements: [], isLoading: false, error: null, sourceOf: () => null } as BuiltOn

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listProjects).mockResolvedValue({
    data: [
      projectFixture({ slug: "crm", title: { en: "CIDOC CRM" } }),
      projectFixture({
        slug: "sci",
        title: { en: "CRMsci" },
        organisation: { segment: "w", name: { en: "Workshop" } },
      }),
      projectFixture({ slug: "unpublished", title: { en: "Draft model" }, status: "draft" }),
      project(),
    ],
  } as never)
  vi.mocked(listReleases).mockResolvedValue({ data: [{ version: "1.0" }, { version: "2.0" }] } as never)
  vi.mocked(releaseClasses).mockImplementation(
    async ({ path }) => ({ data: path.slug === "crm" ? CRM_CLASSES : SCI_CLASSES }) as never
  )
  vi.mocked(resourceTree).mockResolvedValue({ data: OWN } as never)
  vi.mocked(addImport).mockResolvedValue({ data: {} } as never)
  vi.mocked(addReusedElements).mockResolvedValue({ data: [] } as never)
})

function show(value: Ref[] = [], p = project(), onChange = vi.fn(), kind: "class" | "property" = "class") {
  renderInEditor(<BasedOnField label="Based on" value={value} onChange={onChange} kind={kind} project={p} />, {
    builtOn: p.imports?.length ? builtOn : undefined,
    context: {
      languages: ["en"],
      tree: buildTree(OWN),
      refs: { label: (id) => OWN.find((r) => r.local_id === id)?.label ?? null, open: () => {} },
      self: "K2",
      ontology: p,
    },
  })
  return onChange
}

async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Based on …" }))
  const dialog = await screen.findByRole("dialog", { name: "What is this class a kind of?" })
  await within(dialog).findByRole("tree")
  await waitFor(() => expect(within(dialog).queryByRole("status", { name: "Loading…" })).toBeNull())
  return dialog
}

async function chooseModel(dialog: HTMLElement, name: string) {
  fireEvent.pointerDown(within(dialog).getByRole("combobox", { name: "Data model" }), {
    button: 0,
    ctrlKey: false,
    pointerType: "mouse",
  })
  fireEvent.click(await screen.findByRole("option", { name }))
}

const search = (dialog: HTMLElement, text: string) =>
  fireEvent.change(within(dialog).getByRole("searchbox", { name: /Search all data models/ }), {
    target: { value: text },
  })

describe("the Based on field", () => {
  it("shows the chosen parents with their model's name and removes one", () => {
    const onChange = show([{ ref: "K1" }, { uri: `${CRM}E70_Thing` }])
    const chips = screen.getAllByRole("listitem")
    expect(chips[0]).toHaveTextContent("Restoration objectMy model")
    fireEvent.click(screen.getByRole("button", { name: "Remove: Based on 1" }))
    expect(onChange).toHaveBeenCalledWith([{ uri: `${CRM}E70_Thing` }])
  })
})

describe("the Based on dialog", () => {
  it("opens on the model this one builds on; lists this one, those built on, then other published ones", async () => {
    show()
    const dialog = await openDialog()
    expect(within(dialog).getByRole("combobox", { name: "Data model" })).toHaveTextContent("CIDOC CRM 7.1.3")
    expect(within(dialog).getByRole("tree", { name: "Classes of CIDOC CRM 7.1.3" })).toHaveTextContent("CRM Entity")
    fireEvent.pointerDown(within(dialog).getByRole("combobox", { name: "Data model" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    const options = await screen.findAllByRole("option")
    expect(options.map((o) => o.textContent)).toEqual(["My model", "CIDOC CRM 7.1.3", "CRMsci 2.0 · Workshop"])
  })

  it("browses the tree down to a class and picks it; a class not taken yet is taken in first", async () => {
    const onChange = show()
    const dialog = await openDialog()
    while (!within(dialog).queryByRole("button", { name: "Human-Made Object" })) {
      fireEvent.click(within(dialog).getAllByRole("button", { name: "Expand" })[0])
    }
    fireEvent.click(within(dialog).getByRole("button", { name: "Human-Made Object" }))
    expect(dialog).toHaveTextContent("Objects made by people.")
    fireEvent.click(within(dialog).getByRole("button", { name: "Pick" }))
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([{ ref: `${CRM}E22_Human-Made_Object` }]))
    expect(addReusedElements).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { slug: "mine", project: "crm" },
        body: { uris: [`${CRM}E22_Human-Made_Object`] },
      })
    )
    expect(addImport).not.toHaveBeenCalled()
  })

  it("an extension keeps its own classes together; a class based on another model notes where (D3)", async () => {
    show()
    const dialog = await openDialog()
    await chooseModel(dialog, "CRMsci 2.0 · Workshop")
    const tree = await within(dialog).findByRole("tree", { name: "Classes of CRMsci 2.0 · Workshop" })
    const roots = within(tree).getAllByRole("treeitem")
    expect(roots.map((r) => r.textContent)).toEqual([
      "Samplea kind of Thing (CIDOC CRM 7.1.3)",
      "Samplinga kind of Activity (CIDOC CRM 7.1.3)",
    ])
    expect(within(tree).queryByText("Activity")).toBeNull() // CRM classes stay in their own tree
  })

  it("searches all models at once; a hit opens in its model's tree", async () => {
    show()
    const dialog = await openDialog()
    search(dialog, "sampl")
    const hits = await within(dialog).findByRole("list", { name: "Found in the data models" })
    await waitFor(() =>
      expect(
        within(hits)
          .getAllByRole("button")
          .map((b) => b.textContent)
      ).toEqual([
        "Activity in CIDOC CRM 7.1.3", // by its definition
        "Sampling in CRMsci 2.0 · Workshop",
        "Sample in CRMsci 2.0 · Workshop",
      ])
    )
    search(dialog, "removal")
    fireEvent.click(await within(dialog).findByRole("button", { name: "Matter removal in CRMsci 2.0 · Workshop" }))
    const tree = within(dialog).getByRole("tree", { name: "Classes of CRMsci 2.0 · Workshop" })
    expect(within(tree).getByRole("button", { name: "Matter removal" })).toHaveClass("bg-muted") // chosen, its path open
  })

  it("a class of a model not built on yet: one confirmation, then that model is added and the class taken in", async () => {
    const onChange = show([{ ref: "K1" }])
    const dialog = await openDialog()
    search(dialog, "sampling")
    fireEvent.click(await within(dialog).findByRole("button", { name: "Sampling in CRMsci 2.0 · Workshop" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Pick" }))
    expect(dialog).toHaveTextContent("This data model will also build on CRMsci 2.0 · Workshop.")
    expect(addImport).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole("button", { name: "Build on it and pick" }))
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([{ ref: "K1" }, { ref: `${SCI}S2_Sample_Taking` }]))
    expect(addImport).toHaveBeenCalledWith(expect.objectContaining({ body: { project: "sci", version: "2.0" } }))
    expect(addReusedElements).toHaveBeenCalledWith(expect.objectContaining({ path: { slug: "mine", project: "sci" } }))
  })

  it("shows the server's refusal to add a model and keeps the dialog open", async () => {
    vi.mocked(addImport).mockRejectedValue({ code: "reuse.import_exists", detail: "Already built on." })
    const onChange = show()
    const dialog = await openDialog()
    search(dialog, "sampling")
    fireEvent.click(await within(dialog).findByRole("button", { name: "Sampling in CRMsci 2.0 · Workshop" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Pick" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Build on it and pick" }))
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    expect(addReusedElements).not.toHaveBeenCalled()
  })

  it("the entry being edited and parents already chosen cannot be picked", async () => {
    show([{ ref: "K1" }])
    const dialog = await openDialog()
    await chooseModel(dialog, "My model")
    fireEvent.click(within(dialog).getByRole("button", { name: "Restoration object" }))
    expect(within(dialog).getByRole("button", { name: "Pick" })).toBeDisabled()
  })

  it("a data model started empty offers the published models too (ADR-0032 § 3)", async () => {
    show([], project({ origin: "new", imports: [] }))
    const dialog = await openDialog()
    await chooseModel(dialog, "CIDOC CRM 2.0")
    expect(await within(dialog).findByRole("tree", { name: "Classes of CIDOC CRM 2.0" })).toHaveTextContent(
      "CRM Entity"
    )
  })

  it("two models titled alike are told apart by their owners (WP-211)", async () => {
    const copy = (slug: string, name: string) =>
      projectFixture({ slug, title: { en: "CRM copy" }, owners: [{ name, orcid: null }] })
    vi.mocked(listProjects).mockResolvedValue({ data: [copy("copy-a", "Anna M."), copy("copy-b", "Ben K.")] } as never)
    show([], project({ origin: "new", imports: [] }))
    const dialog = await openDialog()
    await chooseModel(dialog, "CRM copy 2.0 · Ben K.")
    expect(await within(dialog).findByRole("tree", { name: "Classes of CRM copy 2.0 · Ben K." })).toBeInTheDocument()
    expect(within(dialog).getByText("Ben K.")).toBeInTheDocument() // the owner line under the choice
    expect(screen.queryByRole("option", { name: "CRM copy 2.0 · Anna M." })).toBeNull() // the list closed
  })

  it("a frozen data model offers only its own classes", async () => {
    show([], project({ origin: "frozen", imports: [] }))
    const dialog = await openDialog()
    expect(within(dialog).getByRole("tree", { name: "Classes of My model" })).toHaveTextContent("Restoration object")
    expect(listReleases).not.toHaveBeenCalled()
    expect(releaseClasses).not.toHaveBeenCalled()
  })

  it("properties get the same dialog with the superproperties of each model (D4)", async () => {
    vi.mocked(releaseProperties).mockImplementation(
      async ({ path }) =>
        ({
          data:
            path.slug === "crm"
              ? [entry(`${CRM}P11_had_participant`, "had participant")]
              : [entry(`${SCI}O1_diminished`, "diminished", [`${CRM}P11_had_participant`])],
        }) as never
    )
    show([], project(), vi.fn(), "property")
    fireEvent.click(screen.getByRole("button", { name: "Based on …" }))
    const dialog = await screen.findByRole("dialog", { name: "What is this property a more specific kind of?" })
    expect(await within(dialog).findByRole("tree", { name: "Properties of CIDOC CRM 7.1.3" })).toHaveTextContent(
      "had participant"
    )
    search(dialog, "dimin")
    expect(
      await within(dialog).findByRole("button", { name: "diminished in CRMsci 2.0 · Workshop" })
    ).toBeInTheDocument()
    expect(releaseClasses).not.toHaveBeenCalled()
    expect(resourceTree).toHaveBeenCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ type: "owl:ObjectProperty" }) })
    )
  })

  it("shows no web addresses or data model codes (tier 1)", async () => {
    show([{ ref: "K1" }])
    expect(document.body.textContent).not.toMatch(TECHNICAL)
    const dialog = await openDialog()
    await chooseModel(dialog, "CRMsci 2.0 · Workshop")
    await within(dialog).findByText(/a kind of Activity/)
    expect(dialog.textContent).not.toMatch(TECHNICAL)
    search(dialog, "sampl")
    await within(dialog).findByRole("list", { name: "Found in the data models" })
    expect(dialog.textContent).not.toMatch(TECHNICAL)
  })
})
