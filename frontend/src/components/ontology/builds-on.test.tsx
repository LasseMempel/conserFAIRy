import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  addImport,
  addReusedElements,
  createResource,
  listProjects,
  listReleases,
  getProject,
  getRelease,
  getResource,
  listResources,
  registryProperties,
  releaseClasses,
  removeReusedElement,
  resourceTree,
} from "@/api/app/sdk.gen"
import type { ProjectDetailOut, ResourceOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { projectFixture } from "@/test/fixtures"
import { storeModelView } from "@/test/graph"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, patch: Record<string, unknown> = {}) => ({
  name,
  iri: `http://example.org/${name}`,
  group: "rdfs",
  kind: "ref",
  lang: false,
  multi: true,
  visible: true,
  derived: false,
  csv_header: name,
  ...patch,
})
const CLASS_PROPS = [prop("label", { kind: "literal", lang: true, multi: false }), prop("subClassOf")]
const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const E22 = `${CRM}E22_Human-Made_Object`
const E5 = `${CRM}E5_Event`
// The CRM release as `GET …/releases/7.1.3` sends it: minted local ids under the release's namespace.
const SNAPSHOT = {
  project: { slug: "crm", namespace: CRM },
  resources: [
    { local_id: "E1_CRM_Entity", type: "owl:Class", status: "active", data: { label: { en: "E1 CRM Entity" } } },
    {
      local_id: "E22_Human-Made_Object",
      type: "owl:Class",
      status: "active",
      data: {
        label: { en: "E22 Human-Made Object" },
        definition: { en: "Physical objects purposely created by human activity." },
        subClassOf: [{ ref: "E1_CRM_Entity" }],
      },
    },
    { local_id: "E5_Event", type: "owl:Class", status: "active", data: { label: { en: "E5 Event" } } },
    {
      local_id: "P108_has_produced",
      type: "owl:ObjectProperty",
      status: "active",
      data: { label: { en: "P108 has produced" } },
    },
  ],
}
const IMPORT = { project: "crm", version: "7.1.3", title: { en: "CIDOC CRM" } }
const project = (patch: Partial<ProjectDetailOut> = {}) =>
  projectFixture({ slug: "mine", origin: "reused", role: "editor", status: "draft", imports: [IMPORT], ...patch })

/** A small fake server: the project's classes by local id (copies: the full URI); the tree is derived from `subClassOf`. */
let store: Map<string, ResourceOut>
const cls = (id: string, label: string, parent?: string): ResourceOut => ({
  local_id: id,
  uri: id.startsWith("http") ? id : null,
  type: "owl:Class",
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "t1",
  data: { label: { en: label }, ...(parent ? { subClassOf: [{ ref: parent }] } : {}) },
})
const rows = () =>
  [...store.values()].map((r) => {
    const parent = ((r.data.subClassOf ?? []) as { ref?: string }[])[0]?.ref ?? null
    return { local_id: r.local_id!, label: (r.data.label as { en: string }).en, parent, status: "active" }
  })

beforeEach(() => {
  vi.clearAllMocks()
  storeModelView("mine", "table")
  store = new Map()
  vi.mocked(registryProperties).mockResolvedValue({ data: CLASS_PROPS } as never)
  vi.mocked(resourceTree).mockImplementation(async () => ({ data: rows() }) as never)
  vi.mocked(listResources).mockImplementation(async ({ query }) => {
    const items = query?.type === "owl:Class" ? [...store.values()] : []
    return { data: { count: items.length, items } } as never
  })
  vi.mocked(getResource).mockImplementation(async ({ query }) => ({ data: store.get(query.local_id)! }) as never)
  vi.mocked(getRelease).mockResolvedValue({ data: SNAPSHOT } as never)
  vi.mocked(getProject).mockResolvedValue({ data: projectFixture({ slug: "crm", effective_namespace: CRM }) } as never)
  vi.mocked(addReusedElements).mockImplementation(async ({ body }) => {
    const added = body.uris.map((uri) =>
      cls(uri, SNAPSHOT.resources.find((r) => CRM + r.local_id === uri)!.data.label.en)
    )
    for (const copy of added) store.set(copy.local_id!, copy)
    return { data: added } as never
  })
  vi.mocked(createResource).mockImplementation(async ({ body }) => {
    const created = { ...cls("C1", ""), data: body.data }
    store.set("C1", created)
    return { data: created } as never
  })
})

afterEach(() => window.localStorage.clear())

const render = (p = project(), route = "/") => renderWithProviders(<ClassBrowser project={p} />, { route })

describe("taking classes from a data model this one builds on", () => {
  it("lists what it builds on; editors search, choose several and take them in", async () => {
    render()
    const section = screen.getByRole("region", { name: "Builds on" })
    expect(section).toHaveTextContent("CIDOC CRM 7.1.3")
    fireEvent.click(within(section).getByRole("button", { name: "Take from CIDOC CRM…" }))
    const dialog = await screen.findByRole("dialog", { name: "Take from CIDOC CRM 7.1.3" })
    await within(dialog).findByText("E5 Event")
    expect(within(dialog).queryByText("P108 has produced")).toBeNull()
    fireEvent.change(within(dialog).getByRole("searchbox"), { target: { value: "purposely" } })
    expect(within(dialog).queryByText("E5 Event")).toBeNull()
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /E22 Human-Made Object/ }))
    fireEvent.change(within(dialog).getByRole("searchbox"), { target: { value: "event" } })
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /E5 Event/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Take 2" }))
    await waitFor(() =>
      expect(addReusedElements).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { slug: "mine", project: "crm" },
          body: { uris: [E22, E5] },
        })
      )
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(
      await within(screen.getByRole("table", { name: "Classes" })).findByRole("button", { name: "Human-Made Object" })
    ).toBeInTheDocument()
  })

  it("shows taken classes as already there", async () => {
    store.set(E22, cls(E22, "E22 Human-Made Object"))
    render()
    await within(await screen.findByRole("table", { name: "Classes" })).findByRole("button", {
      name: "Human-Made Object",
    })
    fireEvent.click(screen.getByRole("button", { name: "Take from CIDOC CRM…" }))
    const dialog = await screen.findByRole("dialog")
    const taken = await within(dialog).findByRole("checkbox", { name: /E22 Human-Made Object/ })
    expect(taken).toBeDisabled()
    expect(taken).toBeChecked()
    expect(within(dialog).getByRole("button", { name: "Take 0" })).toBeDisabled()
  })

  it("a data model started empty offers “Builds on” too (ADR-0032 § 3)", async () => {
    render(project({ origin: "new", imports: [] }))
    const section = screen.getByRole("region", { name: "Builds on" })
    expect(section).toHaveTextContent("This data model does not build on another one yet.")
    expect(within(section).getByRole("button", { name: "Build on a data model" })).toBeInTheDocument()
  })

  it("viewers see what it builds on but no take, add or remove actions", async () => {
    store.set(E22, cls(E22, "E22 Human-Made Object"))
    render(project({ role: "viewer" }), `/?item=${encodeURIComponent(E22)}`)
    // The open detail panel hides the page from the accessibility tree, so the page is queried with `hidden`.
    expect(screen.getByRole("region", { name: "Builds on", hidden: true })).toHaveTextContent("CIDOC CRM 7.1.3")
    expect(await screen.findByRole("heading", { name: "E22 Human-Made Object" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Take from/, hidden: true })).toBeNull()
    expect(screen.queryByRole("button", { name: "Add another data model", hidden: true })).toBeNull()
    expect(screen.queryByRole("button", { name: "More actions for this entry" })).toBeNull()
    expect(screen.queryByRole("button", { name: "New class", hidden: true })).toBeNull()
  })
})

describe("adding another data model to build on", () => {
  it("offers published data models other than this one and those it builds on; the newest version is preselected", async () => {
    vi.mocked(listProjects).mockResolvedValue({
      data: [
        projectFixture({ slug: "mine", kind: "ontology", title: { en: "My model" } }),
        projectFixture({ slug: "crm", kind: "ontology", title: { en: "CIDOC CRM" } }),
        projectFixture({ slug: "crmsci", kind: "ontology", title: { en: "CRMsci" } }),
      ],
    } as never)
    vi.mocked(listReleases).mockResolvedValue({
      data: [
        { version: "1.2", created_at: "", created_by: null },
        { version: "2.0", created_at: "", created_by: null },
      ],
    } as never)
    vi.mocked(addImport).mockResolvedValue({
      data: { project: "crmsci", version: "2.0", title: { en: "CRMsci" } },
    } as never)
    render()
    fireEvent.click(screen.getByRole("button", { name: "Add another data model" }))
    const dialog = await screen.findByRole("dialog", { name: "Build on another data model" })
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: "Version" })).toHaveTextContent("2.0"))
    expect(within(dialog).getByRole("combobox", { name: "Data model" })).toHaveTextContent("CRMsci")
    fireEvent.click(within(dialog).getByRole("button", { name: "Build on it" }))
    await waitFor(() =>
      expect(addImport).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { slug: "mine" },
          body: { project: "crmsci", version: "2.0" },
        })
      )
    )
  })
})

describe("whom the data models to build on belong to (WP-211)", () => {
  const ANNA = { name: "Anna M.", orcid: "0000-0002-1825-0097" }
  const people = [
    ANNA,
    { name: "Ben K.", orcid: null },
    { name: "Cleo P.", orcid: null },
    { name: "Dan R.", orcid: null },
  ]

  it("names the owners of two models titled alike, the organisation of an organisation's model", async () => {
    vi.mocked(listProjects).mockResolvedValue({
      data: [
        projectFixture({ slug: "copy-a", kind: "ontology", title: { en: "CRM copy" }, owners: people }),
        projectFixture({
          slug: "copy-b",
          kind: "ontology",
          title: { en: "CRM copy" },
          owners: [{ name: "Eva S.", orcid: null }],
        }),
        projectFixture({
          slug: "org",
          kind: "ontology",
          title: { en: "CRM copy" },
          organisation: { segment: "w", name: { en: "Workshop" } },
        }),
      ],
    } as never)
    vi.mocked(listReleases).mockResolvedValue({ data: [{ version: "1", created_at: "", created_by: null }] } as never)
    render()
    fireEvent.click(screen.getByRole("button", { name: "Add another data model" }))
    const dialog = await screen.findByRole("dialog", { name: "Build on another data model" })
    const orcid = await within(dialog).findByRole("link", { name: "ORCID record of Anna M." })
    expect(orcid).toHaveAttribute("href", "https://orcid.org/0000-0002-1825-0097")
    expect(orcid).toHaveAttribute("title", "https://orcid.org/0000-0002-1825-0097")
    fireEvent.pointerDown(within(dialog).getByRole("combobox", { name: "Data model" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    const options = (await screen.findAllByRole("option")).map((o) => o.textContent)
    expect(options).toEqual(["CRM copyAnna M., Ben K. +2", "CRM copyEva S.", "CRM copyWorkshop"])
  })
})

describe("removing a taken class", () => {
  it("offers only removal for a copy; when own entries still use it, it names them", async () => {
    store.set(E22, cls(E22, "E22 Human-Made Object"))
    store.set("C1", cls("C1", "Restoration object", E22))
    vi.mocked(removeReusedElement).mockRejectedValue({
      detail: "Other resources still reference this one; deprecate it instead.",
      code: "resource.referenced",
      errors: ["C1"],
    })
    render(project(), `/?item=${encodeURIComponent(E22)}`)
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "More actions for this entry" }))
    const menu = screen.getByRole("menu")
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent)
    ).toEqual(["Remove from this data model…"])
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull()
    await user.click(within(menu).getByRole("menuitem"))
    const dialog = screen.getByRole("alertdialog", { name: "Remove from this data model?" })
    await user.click(within(dialog).getByRole("button", { name: "Remove" }))
    expect(
      await within(dialog).findByText("Your own entries still use it. Change or remove them first:")
    ).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Restoration object" })).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent("no longer in use")
    expect(removeReusedElement).toHaveBeenCalledWith(
      expect.objectContaining({ path: { slug: "mine", project: "crm" }, query: { uri: E22 } })
    )
  })
})

describe("find before create (D2)", () => {
  it("“New class” offers a matching class of CRM before “Create my own”; choosing it takes it in and opens it", async () => {
    render()
    fireEvent.click(await screen.findByRole("button", { name: "New class" }))
    const search = await screen.findByRole("searchbox", { name: "Search the data models this one builds on" })
    expect(screen.queryByRole("button", { name: "Create my own" })).toBeNull()
    fireEvent.change(search, { target: { value: "human-made" } })
    const hit = await screen.findByRole("button", { name: /E22 Human-Made Object/ })
    const own = screen.getByRole("button", { name: "Create my own" })
    expect(hit.compareDocumentPosition(own) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(hit)
    await waitFor(() =>
      expect(addReusedElements).toHaveBeenCalledWith(expect.objectContaining({ body: { uris: [E22] } }))
    )
    await waitFor(() =>
      expect(getResource).toHaveBeenLastCalledWith(expect.objectContaining({ query: { local_id: E22 } }))
    )
  })

  it("an own subclass of a CRM class not taken yet, picked under Based on (WP-159): the parent is taken in first", async () => {
    vi.mocked(listProjects).mockResolvedValue({ data: [] } as never)
    vi.mocked(releaseClasses).mockResolvedValue({
      data: [
        { uri: `${CRM}E1_CRM_Entity`, label: { en: "E1 CRM Entity" }, definition: {}, parents: [] },
        { uri: E22, label: { en: "E22 Human-Made Object" }, definition: {}, parents: [`${CRM}E1_CRM_Entity`] },
      ],
    } as never)
    render()
    fireEvent.click(await screen.findByRole("button", { name: "New class" }))
    fireEvent.change(await screen.findByRole("searchbox", { name: /builds on/ }), { target: { value: "restoration" } })
    fireEvent.click(screen.getByRole("button", { name: "Create my own" }))
    const name = await screen.findByRole("group", { name: "Name" })
    fireEvent.change(within(name).getByLabelText("English"), { target: { value: "Restoration object" } })
    const parent = screen.getByRole("group", { name: "Based on" })
    fireEvent.click(within(parent).getByRole("button", { name: "Based on …" }))
    const dialog = await screen.findByRole("dialog", { name: "What is this class a kind of?" })
    fireEvent.change(within(dialog).getByRole("searchbox", { name: /Search all data models/ }), {
      target: { value: "human" },
    })
    fireEvent.click(await within(dialog).findByRole("button", { name: "E22 Human-Made Object in CIDOC CRM 7.1.3" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Pick" }))
    await waitFor(() =>
      expect(addReusedElements).toHaveBeenCalledWith(expect.objectContaining({ body: { uris: [E22] } }))
    )
    expect(addImport).not.toHaveBeenCalled()
    expect(await within(parent).findByRole("button", { name: "E22 Human-Made Object" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(createResource).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { type: "owl:Class", data: { label: { en: "Restoration object" }, subClassOf: [{ ref: E22 }] } },
        })
      )
    )
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
    const table = screen.getByRole("table", { name: "Classes" })
    const row = (await within(table).findByRole("button", { name: "Restoration object" })).closest("tr")!
    expect(within(row).getByRole("button", { name: "Human-Made Object" })).toBeInTheDocument()
  })
})

describe("an organisation's data model as the one built on (WP-185)", () => {
  it("takes elements under the organisation's addresses the server names, not under a slug-only address", async () => {
    const BASE = "https://w3id.org/cfy/werkstatt/base/"
    const organisation = { segment: "werkstatt", name: { en: "Conservation workshop" } }
    vi.mocked(getRelease).mockResolvedValue({
      data: { ...SNAPSHOT, project: { slug: "base", namespace: null } },
    } as never)
    vi.mocked(getProject).mockResolvedValue({
      data: projectFixture({ slug: "base", organisation, effective_namespace: BASE }),
    } as never)
    vi.mocked(addReusedElements).mockResolvedValue({ data: [] } as never)
    render(project({ imports: [{ project: "base", version: "1.0", title: { en: "Base model" } }] }))
    fireEvent.click(screen.getByRole("button", { name: "Take from Base model…" }))
    const dialog = await screen.findByRole("dialog", { name: "Take from Base model 1.0" })
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: /E5 Event/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Take 1" }))
    await waitFor(() =>
      expect(addReusedElements).toHaveBeenCalledWith(
        expect.objectContaining({ path: { slug: "mine", project: "base" }, body: { uris: [`${BASE}E5_Event`] } })
      )
    )
    expect(getProject).toHaveBeenCalledWith(expect.objectContaining({ path: { slug: "base" } }))
  })
})
