import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { focusManager } from "@tanstack/react-query"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  createResource,
  getResource,
  listResources,
  registryProperties,
  resourceTree,
  updateResource,
} from "@/api/app/sdk.gen"
import type { ResourceOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { ConceptsView } from "@/components/vocabulary/concepts-view"
import { projectFixture } from "@/test/fixtures"
import { storeModelView } from "@/test/graph"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, patch: Record<string, unknown> = {}) => ({
  name,
  iri: `http://www.w3.org/2004/02/skos/core#${name}`,
  group: "skos",
  kind: "literal",
  lang: false,
  multi: false,
  visible: true,
  derived: false,
  csv_header: name,
  ...patch,
})
const CONCEPT_PROPS = [
  prop("prefLabel", { lang: true }),
  prop("notation"),
  prop("definition", { lang: true }),
  prop("broader", { kind: "ref" }),
  prop("narrower", { kind: "ref", multi: true, derived: true }),
]
const CLASS_PROPS = [prop("label", { lang: true }), prop("subClassOf", { kind: "ref", multi: true })]
const VOCAB = projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", role: "editor" })
const concept = (patch: Partial<ResourceOut> = {}): ResourceOut => ({
  local_id: "M",
  uri: "https://example.org/thes/M",
  type: "skos:Concept",
  status: "active",
  replaced_by: null,
  data: { prefLabel: { de: "Metall", en: "Metal" }, broader: { ref: "R" } },
  created_at: "",
  updated_at: "2026-11-13T10:00:00Z",
  ...patch,
})
const TREE = [
  { local_id: "R", label: "Werkstoffe", parent: null, status: "active" },
  { local_id: "M", label: "Metal", parent: "R", status: "active" },
  { local_id: "E", label: "Eisen", parent: "M", status: "active" },
]

beforeEach(() => {
  vi.mocked(registryProperties).mockImplementation(
    async ({ path }) => ({ data: path.type === "owl:Class" ? CLASS_PROPS : CONCEPT_PROPS }) as never
  )
  vi.mocked(resourceTree).mockResolvedValue({ data: TREE } as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: 0, items: [] } } as never)
  vi.mocked(getResource).mockResolvedValue({ data: concept() } as never)
})

const openConcept = (project = VOCAB) => renderWithProviders(<ConceptsView project={project} />, { route: "/?item=M" })
const startEditing = async () => fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
const field = (legend: string) => screen.getByRole("group", { name: legend })

describe("editing an entry in the detail panel", () => {
  it("saves a changed definition with the version it was read at; the panel then shows it", async () => {
    vi.mocked(updateResource).mockImplementation(
      async ({ body }) => ({ data: concept({ data: body.data, updated_at: "t2" }) }) as never
    )
    openConcept()
    await startEditing()
    fireEvent.change(within(field("Definition")).getByLabelText("English"), { target: { value: "A shiny material" } })
    vi.mocked(getResource).mockResolvedValue({
      data: concept({ data: { ...concept().data, definition: { en: "A shiny material" } } }),
    } as never)
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    const call = vi.mocked(updateResource).mock.calls[0][0]
    expect(call.query).toEqual({ local_id: "M" })
    expect(call.body).toEqual({
      updated_at: "2026-11-13T10:00:00Z",
      data: { prefLabel: { de: "Metall", en: "Metal" }, definition: { en: "A shiny material" }, broader: { ref: "R" } },
    })
    expect(await screen.findByText("A shiny material")).toBeInTheDocument()
    expect(screen.queryByRole("form")).toBeNull()
    expect(resourceTree).toHaveBeenCalledTimes(2)
  })

  it("labels fields in plain words; property names stay in the technical details", async () => {
    openConcept()
    expect(await screen.findByText("Broader term")).toBeInTheDocument()
    expect(screen.queryByText("broader")).toBeNull()
    await startEditing()
    expect(field("Term")).toBeInTheDocument()
    expect(screen.queryByRole("group", { name: "Code" })).toBeNull()
  })

  it("shows a translated cycle error at the parent field", async () => {
    vi.mocked(updateResource).mockRejectedValue({
      detail: "Invalid hierarchy.",
      code: "resource.hierarchy",
      items: [{ code: "resource.cycle", params: { label: "Eisen" }, text: "broader: 'E' would create a cycle" }],
    })
    openConcept()
    await startEditing()
    const broader = field("Broader term")
    fireEvent.click(within(broader).getByRole("button", { name: "Remove: Broader term 1" }))
    fireEvent.change(within(broader).getByRole("searchbox"), { target: { value: "Eis" } })
    fireEvent.click(within(broader).getByRole("button", { name: "Eisen E" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await within(broader).findByText("“Eisen” would end up below itself.")).toBeInTheDocument()
    expect(vi.mocked(updateResource).mock.calls[0][0].body.data.broader).toEqual({ ref: "E" })
  })

  it("a stale save opens the conflict dialog; reload shows the current data", async () => {
    const current = concept({ data: { prefLabel: { de: "Metall", en: "Metals" } }, updated_at: "t3" })
    vi.mocked(updateResource).mockRejectedValue({
      detail: "This entry was changed by someone else.",
      code: "resource.stale",
      current,
    })
    openConcept()
    await startEditing()
    const english = within(field("Term")).getByLabelText("English")
    fireEvent.change(english, { target: { value: "Metal (pure)" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByRole("alertdialog", { name: "Someone else changed this entry" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    await waitFor(() => expect(within(field("Term")).getByLabelText("English")).toHaveValue("Metals"))
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  describe("a newer version arriving while the form is open (ADR-0024 A2)", () => {
    const refetch = async () => {
      vi.mocked(getResource).mockResolvedValue({
        data: concept({ data: { prefLabel: { de: "Metall", en: "Metals" } }, updated_at: "t2" }),
      } as never)
      await act(async () => {
        focusManager.setFocused(false)
        focusManager.setFocused(true)
      })
      await waitFor(() => expect(getResource).toHaveBeenCalledTimes(2))
    }

    it("replaces a clean form with a notice", async () => {
      openConcept()
      await startEditing()
      await refetch()
      expect(await screen.findByText(/Someone else saved this entry/)).toBeInTheDocument()
      expect(within(field("Term")).getByLabelText("English")).toHaveValue("Metals")
    })

    it("keeps a changed form on its old version, so the save is refused", async () => {
      vi.mocked(updateResource).mockRejectedValue({
        detail: "stale",
        code: "resource.stale",
        current: concept({ updated_at: "t2" }),
      })
      openConcept()
      await startEditing()
      fireEvent.change(within(field("Term")).getByLabelText("German"), { target: { value: "Metalle" } })
      await refetch()
      expect(within(field("Term")).getByLabelText("German")).toHaveValue("Metalle")
      fireEvent.click(screen.getByRole("button", { name: "Save" }))
      await waitFor(() => expect(updateResource).toHaveBeenCalled())
      expect(vi.mocked(updateResource).mock.calls[0][0].body.updated_at).toBe("2026-11-13T10:00:00Z")
      expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
    })
  })

  it("shows a field that only the registry knows, without frontend changes", async () => {
    vi.mocked(registryProperties).mockResolvedValue({
      data: [...CONCEPT_PROPS, prop("colour", { group: "x" })],
    } as never)
    openConcept()
    await startEditing()
    expect(screen.getByRole("textbox", { name: "colour" })).toBeInTheDocument()
  })

  it.each([
    ["a viewer", projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", role: "viewer" })],
    ["a fixed project", projectFixture({ slug: "thes", kind: "vocabulary", origin: "frozen", role: "owner" })],
  ])("offers no edit or new buttons to %s", async (_, project) => {
    openConcept(project)
    expect(await screen.findByText("Broader term")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull()
    expect(screen.queryByRole("button", { name: "New term" })).toBeNull()
  })

  it("offers no edit button for an imported element of a reused project", async () => {
    const id = "http://www.cidoc-crm.org/cidoc-crm/E22"
    vi.mocked(getResource).mockResolvedValue({
      data: {
        local_id: id,
        uri: id,
        type: "owl:Class",
        status: "active",
        replaced_by: null,
        data: { label: { en: "Human-Made Object" } },
        created_at: "",
        updated_at: "t1",
      },
    } as never)
    renderWithProviders(<ClassBrowser project={projectFixture({ origin: "reused", role: "owner" })} />, {
      route: `/?item=${encodeURIComponent(id)}`,
    })
    expect(await screen.findByText("imported (read-only)")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull()
    expect(screen.getByRole("button", { name: "New class", hidden: true })).toBeInTheDocument() // behind the open panel
  })
})

describe("creating entries", () => {
  it("creates a term from the tab's primary action and opens it", async () => {
    vi.mocked(createResource).mockImplementation(
      async ({ body }) => ({ data: concept({ local_id: "NEW123", data: body.data }) }) as never
    )
    renderWithProviders(<ConceptsView project={VOCAB} />)
    fireEvent.click(await screen.findByRole("button", { name: "New term" }))
    expect(await screen.findByRole("heading", { name: "New term" })).toBeInTheDocument()
    fireEvent.change(within(await screen.findByRole("group", { name: "Term" })).getByLabelText("German"), {
      target: { value: "Holz" },
    })
    vi.mocked(getResource).mockResolvedValue({
      data: concept({ local_id: "NEW123", data: { prefLabel: { de: "Holz" } } }),
    } as never)
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createResource).toHaveBeenCalled())
    expect(vi.mocked(createResource).mock.calls[0][0].body).toEqual({
      type: "skos:Concept",
      data: { prefLabel: { de: "Holz" } },
    })
    await waitFor(() =>
      expect(getResource).toHaveBeenLastCalledWith(expect.objectContaining({ query: { local_id: "NEW123" } }))
    )
  })

  it("a new class created as child of the selected class shows it as its parent in the class table", async () => {
    const classes = [{ local_id: "C1", label: "Object", parent: null, status: "active" }]
    const object: ResourceOut = {
      local_id: "C1",
      uri: "https://example.org/kur/C1",
      type: "owl:Class",
      status: "active",
      replaced_by: null,
      data: { label: { en: "Object" } },
      created_at: "",
      updated_at: "t1",
    }
    const listed = [object]
    vi.mocked(resourceTree).mockResolvedValue({ data: classes } as never)
    vi.mocked(listResources).mockImplementation(async ({ query }) => {
      const items = query?.type === "owl:Class" ? listed : []
      return { data: { count: items.length, items } } as never
    })
    vi.mocked(getResource).mockResolvedValue({ data: object } as never)
    vi.mocked(createResource).mockImplementation(async ({ body }) => {
      vi.mocked(resourceTree).mockResolvedValue({
        data: [...classes, { local_id: "C2", label: "Painting", parent: "C1", status: "active" }],
      } as never)
      const created = { ...object, local_id: "C2", uri: null, data: body.data, updated_at: "t2" }
      listed.push(created)
      return { data: created } as never
    })
    storeModelView("kur", "table")
    renderWithProviders(<ClassBrowser project={projectFixture({ origin: "new", role: "editor" })} />, {
      route: "/?item=C1",
    })
    await userEvent.click(await screen.findByRole("button", { name: "More actions for this entry" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "New child here" }))
    const subClassOf = await screen.findByRole("group", { name: "Based on" })
    expect(within(subClassOf).getByRole("button", { name: "Object" })).toBeInTheDocument()
    fireEvent.change(within(field("Name")).getByLabelText("English"), { target: { value: "Painting" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createResource).toHaveBeenCalled())
    expect(vi.mocked(createResource).mock.calls[0][0].body).toEqual({
      type: "owl:Class",
      data: { label: { en: "Painting" }, subClassOf: [{ ref: "C1" }] },
    })
    await waitFor(() =>
      expect(getResource).toHaveBeenLastCalledWith(expect.objectContaining({ query: { local_id: "C2" } }))
    )
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
    const table = screen.getByRole("table", { name: "Classes" })
    const row = (await within(table).findByRole("button", { name: "Painting" })).closest("tr")!
    expect(within(row).getByRole("button", { name: "Object" })).toBeInTheDocument()
  })
})
