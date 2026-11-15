import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getResource, listResources, registryProperties, resourceTree, updateResource } from "@/api/app/sdk.gen"
import type { ProjectDetailOut, ResourceOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { ConceptsView } from "@/components/vocabulary/concepts-view"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, kind: string, lang: boolean, multi: boolean) => ({
  name,
  iri: `http://example.org/${name}`,
  group: "g",
  kind,
  lang,
  multi,
  visible: true,
  derived: false,
  csv_header: name,
})
const PROPS: Record<string, unknown[]> = {
  "skos:Concept": [prop("prefLabel", "literal", true, false), prop("broader", "ref", false, false)],
  "owl:Class": [prop("label", "literal", true, false), prop("subClassOf", "ref", false, true)],
}
const FIELD: Record<string, string> = { "skos:Concept": "broader", "owl:Class": "subClassOf" }

/** A small fake server: entries by local id; the tree is derived from their parent fields like `GET …/resources/tree`. */
let store: Map<string, ResourceOut>
const entry = (type: string, id: string, label: string, parents: string[] = []): ResourceOut => {
  const field = FIELD[type]
  const refs = parents.map((ref) => ({ ref }))
  const data: Record<string, unknown> = { [type === "owl:Class" ? "label" : "prefLabel"]: { en: label } }
  if (refs.length) data[field] = type === "owl:Class" ? refs : refs[0]
  return { local_id: id, uri: null, type, status: "active", replaced_by: null, data, created_at: "", updated_at: "t1" }
}
const parentsIn = (resource: ResourceOut): string[] => {
  const value = resource.data[FIELD[resource.type]]
  return (Array.isArray(value) ? value : value ? [value] : []).flatMap((v: { ref?: string }) => (v.ref ? [v.ref] : []))
}
const rows = () =>
  [...store.values()].flatMap((resource) => {
    const label = Object.values(resource.data.prefLabel ?? resource.data.label ?? {})[0] as string
    const parents = parentsIn(resource)
    return (parents.length ? parents : [null]).map((parent) => ({
      local_id: resource.local_id!,
      label,
      parent,
      status: "active",
    }))
  })

beforeEach(() => {
  vi.mocked(registryProperties).mockImplementation(async ({ path }) => ({ data: PROPS[path.type] }) as never)
  vi.mocked(resourceTree).mockImplementation(async () => ({ data: rows() }) as never)
  vi.mocked(listResources).mockResolvedValue({ data: { count: 0, items: [] } } as never)
  vi.mocked(getResource).mockImplementation(async ({ query }) => ({ data: store.get(query.local_id)! }) as never)
  vi.mocked(updateResource).mockImplementation(async ({ query, body }) => {
    const next = { ...store.get(query.local_id)!, data: body.data, updated_at: "t2" }
    store.set(query.local_id, next)
    return { data: next } as never
  })
})

afterEach(() => window.localStorage.clear())

const tree = () => screen.getByRole("tree", { hidden: true })
const row = (label: string, under?: string): HTMLElement => {
  const scope = under ? within(row(under).closest("li")!) : within(tree())
  return scope.getAllByRole("button", { name: label, hidden: true }).find((b) => b.textContent === label)!
}
const expand = (label: string) =>
  fireEvent.click(within(row(label).parentElement!).getByRole("button", { name: "Expand", hidden: true }))
const lastBody = () => vi.mocked(updateResource).mock.calls.at(-1)![0].body

const VOCAB = projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", role: "editor" })
const concepts = () => {
  store = new Map([
    ["R", entry("skos:Concept", "R", "Werkstoffe")],
    ["S", entry("skos:Concept", "S", "Stoffe")],
    ["M", entry("skos:Concept", "M", "Metal", ["R"])],
    ["E", entry("skos:Concept", "E", "Eisen", ["M"])],
  ])
}
const openConcepts = async (project: ProjectDetailOut = VOCAB, route = "/") => {
  window.localStorage.setItem(`conserfairy:view:${project.slug}`, "tree")
  renderWithProviders(<ConceptsView project={project} />, { route })
  await screen.findByRole("tree", { hidden: true })
  expand("Werkstoffe")
}

describe("moving a term by drag and drop", () => {
  beforeEach(concepts)

  it("saves the new parent with the version just read; tree, detail and notice follow", async () => {
    await openConcepts()
    fireEvent.dragStart(row("Metal"))
    expect(screen.getByText("Drop here to move to the top level")).toBeInTheDocument()
    expect(fireEvent.dragOver(row("Stoffe"))).toBe(false)
    fireEvent.drop(row("Stoffe"))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(getResource).toHaveBeenCalledWith(expect.objectContaining({ query: { local_id: "M" } }))
    expect(lastBody()).toEqual({ data: { prefLabel: { en: "Metal" }, broader: { ref: "S" } }, updated_at: "t1" })
    expect(await screen.findByRole("status")).toHaveTextContent("Moved “Metal” under “Stoffe”.")
    await waitFor(() => expect(within(row("Werkstoffe").closest("li")!).queryByText("Metal")).toBeNull())
    expand("Stoffe")
    fireEvent.click(row("Metal", "Stoffe"))
    const path = await screen.findByRole("navigation", { name: "Path" })
    expect(path).toHaveTextContent("Stoffe")
  })

  it("moves to the top level through the drop zone", async () => {
    await openConcepts()
    fireEvent.dragStart(row("Metal"))
    fireEvent.drop(screen.getByText("Drop here to move to the top level"))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastBody().data).toEqual({ prefLabel: { en: "Metal" } })
    expect(await screen.findByRole("status")).toHaveTextContent("Moved “Metal” to the top level.")
  })

  it("does not offer the entry itself, what lies below it or the parent it came from", async () => {
    await openConcepts()
    expand("Metal")
    fireEvent.dragStart(row("Metal"))
    expect(fireEvent.dragOver(row("Eisen"))).toBe(true)
    expect(fireEvent.dragOver(row("Metal"))).toBe(true)
    expect(fireEvent.dragOver(row("Werkstoffe"))).toBe(true)
    fireEvent.drop(row("Eisen"))
    fireEvent.dragEnd(row("Metal"))
    expect(updateResource).not.toHaveBeenCalled()
    expect(screen.queryByText("Drop here to move to the top level")).toBeNull()
  })

  it("shows a cycle the server still finds in plain words", async () => {
    vi.mocked(updateResource).mockRejectedValueOnce({
      detail: "Invalid hierarchy.",
      code: "resource.hierarchy",
      params: {},
      items: [{ code: "resource.cycle", params: { label: "Stoffe" }, text: "broader: 'S' would create a cycle" }],
    })
    await openConcepts()
    fireEvent.dragStart(row("Metal"))
    fireEvent.drop(row("Stoffe"))
    expect(await screen.findByText("“Stoffe” would end up below itself.")).toBeInTheDocument()
    expect(screen.queryByText(/would create a cycle/)).toBeNull()
  })

  it("an entry changed meanwhile meets the conflict dialog and the tree is fetched again", async () => {
    vi.mocked(updateResource).mockRejectedValueOnce({
      detail: "stale",
      code: "resource.stale",
      current: { ...store.get("M")!, updated_at: "t3" },
    })
    await openConcepts()
    const calls = vi.mocked(resourceTree).mock.calls.length
    fireEvent.dragStart(row("Metal"))
    fireEvent.drop(row("Stoffe"))
    expect(await screen.findByRole("alertdialog", { name: "Someone else changed this entry" })).toBeInTheDocument()
    await waitFor(() => expect(vi.mocked(resourceTree).mock.calls.length).toBeGreaterThan(calls))
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(screen.queryByRole("status")).toBeNull()
  })

  it("an entry with unsaved changes in its edit form cannot be dragged until the form closes", async () => {
    await openConcepts(VOCAB, "/?item=M")
    expect(row("Metal")).toHaveAttribute("draggable", "true")
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    const input = await screen.findByDisplayValue("Metal")
    fireEvent.change(input, { target: { value: "Metall" } })
    await waitFor(() => expect(row("Metal")).not.toHaveAttribute("draggable"))
    expect(row("Stoffe")).toHaveAttribute("draggable", "true")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(row("Metal")).toHaveAttribute("draggable", "true"))
  })
})

describe("read-only trees", () => {
  beforeEach(concepts)

  it.each([
    ["viewers", projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", role: "viewer" })],
    ["fixed projects", projectFixture({ slug: "thes", kind: "vocabulary", origin: "frozen", role: "owner" })],
  ])("%s can neither drag nor move", async (_, project) => {
    await openConcepts(project, "/?item=M")
    expect(await screen.findByRole("heading", { name: "Metal" })).toBeInTheDocument()
    expect(row("Metal")).not.toHaveAttribute("draggable")
    expect(row("Stoffe")).not.toHaveAttribute("draggable")
    expect(screen.queryByRole("button", { name: "More actions for this entry" })).toBeNull()
  })
})

const ONTOLOGY = projectFixture({ slug: "onto", kind: "ontology", origin: "new", role: "editor" })
const classes = (parents = ["A", "B"]) => {
  store = new Map([
    ["A", entry("owl:Class", "A", "Alpha")],
    ["B", entry("owl:Class", "B", "Beta")],
    ["C", entry("owl:Class", "C", "Gamma")],
    ["D", entry("owl:Class", "D", "Delta")],
    ["X", entry("owl:Class", "X", "Xylem", parents)],
  ])
}
const openClasses = async (project: ProjectDetailOut = ONTOLOGY, route = "/") => {
  renderWithProviders(<ClassBrowser project={project} />, { route })
  await screen.findByRole("tree", { hidden: true })
}

describe("moving a class with several parents", () => {
  it("a drag leaves only the parent it was dragged from; step by step it leaves them all", async () => {
    classes()
    await openClasses()
    expand("Alpha")
    expand("Beta")
    fireEvent.dragStart(row("Xylem", "Alpha"))
    fireEvent.drop(row("Gamma"))
    await waitFor(() => expect(updateResource).toHaveBeenCalledTimes(1))
    expect(lastBody().data).toEqual({ label: { en: "Xylem" }, subClassOf: [{ ref: "B" }, { ref: "C" }] })
    await waitFor(() => expect(within(row("Alpha").closest("li")!).queryByText("Xylem")).toBeNull())
    fireEvent.dragStart(row("Xylem", "Beta"))
    fireEvent.drop(row("Gamma"))
    await waitFor(() => expect(updateResource).toHaveBeenCalledTimes(2))
    expect(lastBody().data).toEqual({ label: { en: "Xylem" }, subClassOf: [{ ref: "C" }] })
  })

  it('"Move to…" works by keyboard alone and puts the class under the chosen one only', async () => {
    classes()
    await openClasses(ONTOLOGY, "/?item=X")
    const user = userEvent.setup()
    const menu = await screen.findByRole("button", { name: "More actions for this entry" })
    menu.focus()
    await user.keyboard("{Enter}")
    const item = await screen.findByRole("menuitem", { name: "Move to…" })
    await waitFor(() => expect(item).toHaveFocus())
    await user.keyboard("{Enter}")
    const dialog = await screen.findByRole("dialog", { name: "Move to" })
    const search = within(dialog).getByRole("searchbox", { name: "Search for the new place" })
    await waitFor(() => expect(search).toHaveFocus())
    await user.keyboard("l")
    expect(within(dialog).queryByRole("button", { name: "Xylem" })).toBeNull()
    await user.keyboard("ta")
    await user.tab()
    await user.tab()
    expect(within(dialog).getByRole("button", { name: "Delta" })).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(within(dialog).getByRole("button", { name: "Delta" })).toHaveAttribute("aria-pressed", "true")
    within(dialog).getByRole("button", { name: "Move" }).focus()
    await user.keyboard("{Enter}")
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastBody()).toEqual({ data: { label: { en: "Xylem" }, subClassOf: [{ ref: "D" }] }, updated_at: "t1" })
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Move to" })).toBeNull())
    expect(await screen.findByRole("status")).toHaveTextContent("Moved “Xylem” under “Delta”.")
  })

  it('"Move to…" does not offer the class itself or what lies below it', async () => {
    store = new Map([
      ["A", entry("owl:Class", "A", "Alpha")],
      ["X", entry("owl:Class", "X", "Xylem", ["A"])],
      ["Y", entry("owl:Class", "Y", "Xylophon", ["X"])],
    ])
    await openClasses(ONTOLOGY, "/?item=X")
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "More actions for this entry" }))
    await user.click(screen.getByRole("menuitem", { name: "Move to…" }))
    const dialog = await screen.findByRole("dialog", { name: "Move to" })
    fireEvent.change(within(dialog).getByRole("searchbox"), { target: { value: "x" } })
    expect(within(dialog).getByText("No matching entries.")).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Move" })).toBeDisabled()
  })

  it('imported classes of a reused project are not draggable and have no "Move to…"; own ones are', async () => {
    store = new Map([
      ["http://example.org/I", entry("owl:Class", "http://example.org/I", "Imported")],
      ["C1", entry("owl:Class", "C1", "Own")],
    ])
    await openClasses(
      projectFixture({ slug: "onto", kind: "ontology", origin: "reused", role: "editor" }),
      "/?item=http%3A%2F%2Fexample.org%2FI"
    )
    expect(await screen.findByRole("heading", { name: "Imported" })).toBeInTheDocument()
    expect(row("Imported")).not.toHaveAttribute("draggable")
    expect(row("Own")).toHaveAttribute("draggable", "true")
    expect(screen.queryByRole("button", { name: "More actions for this entry" })).toBeNull()
  })
})
