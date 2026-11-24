import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
  createResource,
  getResource,
  listResources,
  registryProperties,
  resourceTree,
  updateResource,
} from "@/api/app/sdk.gen"
import type { ProjectDetailOut, ResourceOut } from "@/api/app/types.gen"
import { ClassBrowser } from "@/components/ontology/class-browser"
import { projectFixture } from "@/test/fixtures"
import { findClassGraph } from "@/test/graph"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const prop = (name: string, patch: Record<string, unknown> = {}) => ({
  name,
  iri: `http://example.org/${name}`,
  group: "rdfs",
  kind: "ref",
  lang: false,
  multi: false,
  visible: true,
  derived: false,
  csv_header: name,
  ...patch,
})
const LABEL = prop("label", { kind: "literal", lang: true })
const PROPS: Record<string, unknown[]> = {
  "owl:Class": [LABEL, prop("subClassOf", { multi: true })],
  "owl:ObjectProperty": [LABEL, prop("domain", { multi: true }), prop("range", { multi: true })],
  "owl:DatatypeProperty": [LABEL, prop("domain", { multi: true })],
}
const E53 = "http://www.cidoc-crm.org/cidoc-crm/E53_Place"

/** A small fake server: classes and properties by local id; the tree is derived from `subClassOf` like `GET …/resources/tree`. */
let store: Map<string, ResourceOut>
const entry = (type: string, id: string, data: Record<string, unknown>): ResourceOut => ({
  local_id: id,
  uri: null,
  type,
  status: "active",
  replaced_by: null,
  created_at: "",
  updated_at: "t1",
  data,
})
const cls = (id: string, label: string, parents: string[] = []) =>
  entry("owl:Class", id, {
    label: { en: label },
    ...(parents.length ? { subClassOf: parents.map((ref) => ({ ref })) } : {}),
  })
const rows = () =>
  [...store.values()]
    .filter((r) => r.type === "owl:Class")
    .flatMap((r) => {
      const parents = ((r.data.subClassOf ?? []) as { ref?: string }[]).flatMap((v) => (v.ref ? [v.ref] : []))
      const label = (r.data.label as { en: string }).en
      return (parents.length ? parents : [null]).map((parent) => ({
        local_id: r.local_id!,
        label,
        parent,
        status: "active",
      }))
    })

beforeAll(() => {
  const svg = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect }
  svg.getBBox ??= () => ({ x: 0, y: 0, width: 40, height: 12 }) as DOMRect
  // React Flow looks for a handle under the pointer first; jsdom has no layout, so the clicked handle itself is used.
  document.elementFromPoint ??= () => null
})

// Thing > Actor > Person; Thing > Event; Person —carried out→ Event; Event —took place at→ E53_Place (outside the project).
beforeEach(() => {
  store = new Map([
    ["thing", cls("thing", "Thing")],
    ["actor", cls("actor", "Actor", ["thing"])],
    ["person", cls("person", "Person", ["actor"])],
    ["event", cls("event", "Event", ["thing"])],
    [
      "carried",
      entry("owl:ObjectProperty", "carried", {
        label: { en: "carried out" },
        domain: [{ ref: "person" }],
        range: [{ ref: "event" }],
      }),
    ],
    [
      "place",
      entry("owl:ObjectProperty", "place", {
        label: { en: "took place at" },
        domain: [{ ref: "event" }],
        range: [{ uri: E53 }],
      }),
    ],
  ])
  vi.mocked(registryProperties).mockImplementation(async ({ path }) => ({ data: PROPS[path.type] }) as never)
  vi.mocked(resourceTree).mockImplementation(async () => ({ data: rows() }) as never)
  vi.mocked(listResources).mockImplementation(async ({ query }) => {
    const items = [...store.values()].filter((r) => r.type === query?.type)
    return { data: { count: items.length, items } } as never
  })
  vi.mocked(getResource).mockImplementation(async ({ query }) => ({ data: store.get(query.local_id)! }) as never)
  vi.mocked(updateResource).mockImplementation(async ({ query, body }) => {
    const next = { ...store.get(query.local_id)!, data: body.data, updated_at: "t2" }
    store.set(query.local_id, next)
    return { data: next } as never
  })
  vi.mocked(createResource).mockImplementation(async ({ body }) => {
    const created = entry(body.type, "rel", body.data)
    store.set("rel", created)
    return { data: created } as never
  })
  window.localStorage.setItem("conserfairy:view:classes:onto", "graph")
})

afterEach(() => window.localStorage.clear())

const EDITOR = projectFixture({ slug: "onto", origin: "new", role: "editor" })
const hidden = { hidden: true }
/** Without a selection the graph shows every class (WP-178 D3); a selected class is focused with what its relations reach. */
const open = async (project: ProjectDetailOut = EDITOR, route = "/") => {
  const view = renderWithProviders(<ClassBrowser project={project} />, { route })
  await findClassGraph()
  await waitFor(() => expect(document.querySelector(".react-flow__edge")).not.toBeNull())
  return view
}
const nodeEl = (id: string) => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`)!
const handle = (id: string, type: "source" | "target") =>
  nodeEl(id).querySelector<HTMLElement>(`.react-flow__handle.${type}`)!
const edgeEl = (id: string) => document.querySelector<SVGElement>(`.react-flow__edge[data-id="${CSS.escape(id)}"]`)
/** Click-to-connect (React Flow's `connectOnClick`): the source handle of one class, then the target handle of the other. */
const connect = (from: string, to: string) => {
  fireEvent.click(handle(from, "source"))
  fireEvent.click(handle(to, "target"))
}
const menu = () => screen.findByRole("dialog", { name: "Connect two classes" })
/** A click on an edge opens its menu (WP-191). */
const edgeMenu = async (id: string) => {
  fireEvent.click(edgeEl(id)!)
  return screen.findByRole("menu", { name: "Actions for this connection" })
}
/** "Remove…" in an edge's menu opens the confirmation. */
const removeEdge = async (id: string, title: string) => {
  await userEvent.click(within(await edgeMenu(id)).getByRole("menuitem", { name: "Remove…" }))
  return screen.findByRole("dialog", { name: title })
}
const lastUpdate = () => vi.mocked(updateResource).mock.calls.at(-1)![0]

describe("connecting classes in the graph (WP-118)", () => {
  it("“is a kind of” adds the superclass with the version just read; graph and tree show it", async () => {
    await open()
    connect("person", "event")
    await userEvent.click(within(await menu()).getByRole("button", { name: "“Person” is a kind of “Event”" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().query).toEqual({ local_id: "person" })
    expect(lastUpdate().body).toEqual({
      data: { label: { en: "Person" }, subClassOf: [{ ref: "actor" }, { ref: "event" }] },
      updated_at: "t1",
    })
    expect(await screen.findByText("“Person” is now a kind of “Event”.")).toBeInTheDocument()
    await waitFor(() => expect(edgeEl("kindOf:person>event")).not.toBeNull())
    fireEvent.click(screen.getByRole("button", { name: "List", ...hidden }))
    const tree = await screen.findByRole("tree", hidden)
    const expand = (label: string) =>
      fireEvent.click(
        within(within(tree).getByRole("button", { name: label, ...hidden }).parentElement!).getByRole("button", {
          name: "Expand",
          ...hidden,
        })
      )
    expand("Thing")
    expand("Event")
    expect(within(tree).getAllByRole("button", { name: "Person", ...hidden })).toHaveLength(1)
  })

  it("adds a class outside the project by its web address", async () => {
    await open(EDITOR, "/?item=event")
    connect("event", `foreign:${E53}`)
    await userEvent.click(within(await menu()).getByRole("button", { name: "“Event” is a kind of “E53_Place”" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().body.data.subClassOf).toEqual([{ ref: "thing" }, { uri: E53 }])
  })

  it("refuses a cycle in plain words without a request", async () => {
    await open()
    connect("actor", "person")
    await userEvent.click(within(await menu()).getByRole("button", { name: "“Actor” is a kind of “Person”" }))
    expect(await screen.findByText("“Actor” would end up below itself.")).toBeInTheDocument()
    expect(updateResource).not.toHaveBeenCalled()
  })

  it("“new relation” opens the property form with domain and range filled in; after saving the edge appears", async () => {
    await open()
    connect("actor", "thing")
    await userEvent.click(within(await menu()).getByRole("button", { name: "New relation from “Actor” to “Thing”" }))
    const form = await screen.findByRole("form")
    fireEvent.change(within(form).getAllByLabelText("English")[0], { target: { value: "admires" } })
    fireEvent.click(within(form).getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createResource).toHaveBeenCalled())
    expect(vi.mocked(createResource).mock.calls[0][0].body).toEqual({
      type: "owl:ObjectProperty",
      data: { label: { en: "admires" }, domain: [{ ref: "actor" }], range: [{ ref: "thing" }] },
    })
    await waitFor(() => expect(edgeEl("relation:rel:actor>thing")).not.toBeNull())
  })

  it("“add to an existing relation” adds the two classes to its lists (WP-132)", async () => {
    await open()
    connect("actor", "event")
    await userEvent.click(within(await menu()).getByRole("button", { name: "Add to an existing relation…" }))
    expect(
      within(await menu()).getByText("Which relation should also connect “Actor” and “Event”?")
    ).toBeInTheDocument()
    await userEvent.click(within(await menu()).getByRole("button", { name: "carried out" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().query).toEqual({ local_id: "carried" })
    expect(lastUpdate().body).toEqual({
      data: { label: { en: "carried out" }, domain: [{ ref: "person" }, { ref: "actor" }], range: [{ ref: "event" }] },
      updated_at: "t1",
    })
    expect(await screen.findByText("“carried out” now also connects “Actor” and “Event”.")).toBeInTheDocument()
    await waitFor(() => expect(edgeEl("relation:carried:actor>event")).not.toBeNull())
  })

  it("an entry changed meanwhile meets the conflict dialog and the graph is fetched again", async () => {
    vi.mocked(updateResource).mockRejectedValueOnce({
      detail: "stale",
      code: "resource.stale",
      current: { ...store.get("person")!, updated_at: "t3" },
    })
    await open()
    const calls = vi.mocked(resourceTree).mock.calls.length
    connect("person", "event")
    await userEvent.click(within(await menu()).getByRole("button", { name: "“Person” is a kind of “Event”" }))
    expect(await screen.findByRole("alertdialog", { name: "Someone else changed this entry" })).toBeInTheDocument()
    await waitFor(() => expect(vi.mocked(resourceTree).mock.calls.length).toBeGreaterThan(calls))
  })

  it("no connection starts from the class whose edit form has unsaved changes", async () => {
    await open(EDITOR, "/?item=person")
    expect(handle("person", "source")).toHaveClass("connectablestart")
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    fireEvent.change((await screen.findAllByLabelText("English"))[0], { target: { value: "Human" } })
    await waitFor(() => expect(handle("person", "source")).not.toHaveClass("connectablestart"))
    expect(handle("event", "source")).toHaveClass("connectablestart")
  })
})

describe("“+ value” on a class (WP-128)", () => {
  const addValue = (label: string) => screen.queryByRole("button", { name: `Add a value to “${label}”`, ...hidden })

  it("opens the new-property form that applies to the class, with text as its value type", async () => {
    await open()
    fireEvent.click(addValue("Person")!)
    const form = await screen.findByRole("form")
    expect(within(form).getByRole("radio", { name: "Text" })).toBeChecked()
    fireEvent.change(within(form).getAllByLabelText("English")[0], { target: { value: "nickname" } })
    fireEvent.click(within(form).getByRole("button", { name: "Save" }))
    await waitFor(() => expect(createResource).toHaveBeenCalled())
    expect(vi.mocked(createResource).mock.calls[0][0].body).toEqual({
      type: "owl:DatatypeProperty",
      data: {
        label: { en: "nickname" },
        domain: [{ ref: "person" }],
        range: [{ uri: "http://www.w3.org/2001/XMLSchema#string" }],
      },
    })
  })

  it("is not on classes outside the project and is blocked while the class's edit form has unsaved changes", async () => {
    await open(EDITOR, "/?item=event")
    expect(addValue("Event")).toBeInTheDocument()
    expect(addValue("E53_Place")).toBeNull()
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    fireEvent.change((await screen.findAllByLabelText("English"))[0], { target: { value: "Happening" } })
    await waitFor(() => expect(addValue("Event")).toBeDisabled())
    expect(addValue("Person")).toBeEnabled()
  })

  it("is not offered to viewers nor on classes taken from a built-on data model", async () => {
    await open(projectFixture({ slug: "onto", origin: "new", role: "viewer" }))
    expect(addValue("Person")).toBeNull()
    cleanup()
    const E21 = "http://www.cidoc-crm.org/cidoc-crm/E21_Person"
    store.set("person", cls("person", "Person", ["actor", E21]))
    store.set(E21, cls(E21, "E21 Person", ["thing"]))
    await open(projectFixture({ slug: "onto", origin: "reused", role: "editor" }))
    expect(addValue("Person")).toBeInTheDocument()
    expect(addValue("E21 Person")).toBeNull()
  })
})

describe("removing edges in the graph (WP-118)", () => {
  it("removes a superclass after a confirmation", async () => {
    await open()
    const dialog = await removeEdge("kindOf:person>actor", "“Person” is a kind of “Actor”")
    expect(updateResource).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().body).toEqual({ data: { label: { en: "Person" } }, updated_at: "t1" })
    expect(await screen.findByText("The connection was removed.")).toBeInTheDocument()
  })

  it("removes a relation's domain and range", async () => {
    await open()
    const dialog = await removeEdge("relation:carried:person>event", "“Person” carried out “Event”")
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().query).toEqual({ local_id: "carried" })
    expect(lastUpdate().body.data).toEqual({ label: { en: "carried out" } })
    await waitFor(() => expect(edgeEl("relation:carried:person>event")).toBeNull())
  })

  it("removes only the class of the side that lists several (WP-132 D3)", async () => {
    store.set(
      "carried",
      entry("owl:ObjectProperty", "carried", {
        label: { en: "carried out" },
        domain: [{ ref: "person" }, { ref: "actor" }],
        range: [{ ref: "event" }],
      })
    )
    await open()
    const dialog = await removeEdge("relation:carried:person>event", "“Person” carried out “Event”")
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().body.data).toEqual({
      label: { en: "carried out" },
      domain: [{ ref: "actor" }],
      range: [{ ref: "event" }],
    })
    await waitFor(() => expect(edgeEl("relation:carried:person>event")).toBeNull())
  })

  it("asks which end leaves when both sides list several classes", async () => {
    store.set(
      "carried",
      entry("owl:ObjectProperty", "carried", {
        label: { en: "carried out" },
        domain: [{ ref: "person" }, { ref: "actor" }],
        range: [{ ref: "event" }, { ref: "thing" }],
      })
    )
    await open()
    const dialog = await removeEdge("relation:carried:person>event", "“Person” carried out “Event”")
    expect(within(dialog).queryByRole("button", { name: "Remove" })).toBeNull()
    expect(within(dialog).getByRole("button", { name: "Remove “Event” from “value”" })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove “Person” from “applies to”" }))
    await waitFor(() => expect(updateResource).toHaveBeenCalled())
    expect(lastUpdate().body.data).toEqual({
      label: { en: "carried out" },
      domain: [{ ref: "actor" }],
      range: [{ ref: "event" }, { ref: "thing" }],
    })
  })

  it("opens a relation, also one to a class outside the project; “is a kind of” has nothing to open", async () => {
    const { router } = await open()
    const kind = await edgeMenu("kindOf:event>thing")
    expect(
      within(kind)
        .getAllByRole("menuitem")
        .map((item) => item.textContent)
    ).toEqual(["Remove…"])
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
    await userEvent.click(
      within(await edgeMenu(`relation:place:event>foreign:${E53}`)).getByRole("menuitem", { name: "Open relation" })
    )
    expect(router.state.location.search).toBe("?item=place")
  })

  it("right-click opens the same menu", async () => {
    await open()
    fireEvent.contextMenu(edgeEl("relation:carried:person>event")!)
    const items = within(await screen.findByRole("menu", { name: "Actions for this connection" })).getAllByRole(
      "menuitem"
    )
    expect(items.map((item) => item.textContent)).toEqual(["Open relation", "Remove…"])
  })
})

describe("read-only graphs (WP-118)", () => {
  const connectable = () => document.querySelectorAll(".react-flow__handle.connectable")

  it.each([
    ["a viewer", projectFixture({ slug: "onto", origin: "new", role: "viewer" })],
    ["a fixed project", projectFixture({ slug: "onto", origin: "frozen", role: "owner" })],
  ])("%s offers no connections and no removal", async (_, project) => {
    await open(project)
    expect(connectable()).toHaveLength(0)
    fireEvent.click(edgeEl("kindOf:person>actor")!)
    expect(screen.queryByRole("menu")).toBeNull()
    const items = within(await edgeMenu("relation:carried:person>event")).getAllByRole("menuitem")
    expect(items.map((item) => item.textContent)).toEqual(["Open relation"])
  })

  it("imported classes of a reused project are no start, but may be a target", async () => {
    const E21 = "http://www.cidoc-crm.org/cidoc-crm/E21_Person"
    store.set("person", cls("person", "Person", ["actor", E21]))
    store.set(E21, cls(E21, "E21 Person", ["thing"]))
    await open(projectFixture({ slug: "onto", origin: "reused", role: "editor" }))
    expect(handle(E21, "source")).not.toHaveClass("connectablestart")
    expect(handle(E21, "target")).toHaveClass("connectableend")
    expect(handle("person", "source")).toHaveClass("connectablestart")
    connect("person", E21)
    expect(await menu()).toBeInTheDocument()
  })
})

describe("a class's menu (WP-191)", () => {
  const OWN = [
    "Show details",
    "Focus here",
    "New child here",
    "Add property",
    "Move to…",
    "No longer in use…",
    "Delete…",
  ]
  const items = (menu: HTMLElement) =>
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent)
  const dots = (label: string) => screen.queryByRole("button", { name: `Actions for “${label}”` })
  const card = (id: string) => nodeEl(id).querySelector<HTMLElement>('[data-testid="class-node"]')!
  const rightClick = async (id: string) => {
    fireEvent.contextMenu(card(id))
    return screen.findByRole("menu")
  }

  it("“⋯” on the selected class and right-click on any class list the same actions", async () => {
    await open(EDITOR, "/?item=person")
    expect(dots("Event")).toBeNull()
    await userEvent.click(dots("Person")!)
    expect(items(await screen.findByRole("menu"))).toEqual(OWN)
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
    expect(items(await rightClick("event"))).toEqual(OWN)
  })

  it("a long press with a finger opens the menu; moving the finger or a mouse does not", async () => {
    await open()
    const at = { pointerType: "touch", clientX: 10, clientY: 10 }
    fireEvent.pointerDown(card("person"), at)
    expect(items(await screen.findByRole("menu", { name: "Actions for “Person”" }))).toEqual(OWN)
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
    fireEvent.pointerDown(card("event"), at)
    fireEvent.pointerMove(card("event"), { ...at, clientX: 30 })
    fireEvent.pointerDown(card("actor"), { ...at, pointerType: "mouse" })
    await new Promise((resolve) => setTimeout(resolve, 800))
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("opens from the keyboard and Escape closes it", async () => {
    await open(EDITOR, "/?item=person")
    dots("Person")!.focus()
    await userEvent.keyboard("{Enter}")
    expect(await screen.findByRole("menu")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
    expect(dots("Person")).toHaveFocus()
  })

  it("“Add property” starts a property that applies to the class; “Delete…” asks first", async () => {
    await open()
    await userEvent.click(within(await rightClick("person")).getByRole("menuitem", { name: "Add property" }))
    expect(await screen.findByRole("form")).toBeInTheDocument()
    cleanup()
    await open()
    await userEvent.click(within(await rightClick("person")).getByRole("menuitem", { name: "Delete…" }))
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
  })

  it("“Focus here” moves the focus to the class", async () => {
    await open()
    await userEvent.click(within(await rightClick("event")).getByRole("menuitem", { name: "Focus here" }))
    await waitFor(() => expect(nodeEl("actor")).toBeNull())
    expect(nodeEl("event")).not.toBeNull()
  })

  it("actions that link to the class wait while its edit form has unsaved changes", async () => {
    await open(EDITOR, "/?item=person")
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }))
    fireEvent.change((await screen.findAllByLabelText("English"))[0], { target: { value: "Human" } })
    await waitFor(() => expect(handle("person", "source")).not.toHaveClass("connectablestart"))
    const menu = await rightClick("person")
    const state = (name: string) => within(menu).getByRole("menuitem", { name }).getAttribute("aria-disabled")
    expect(["New child here", "Add property", "Move to…"].map(state)).toEqual(["true", "true", "true"])
    expect(state("Delete…")).toBeNull()
  })

  it("a viewer only opens and focuses; a class outside the project has no menu", async () => {
    await open(projectFixture({ slug: "onto", origin: "new", role: "viewer" }), "/?item=event")
    await userEvent.click(dots("Event")!)
    expect(items(await screen.findByRole("menu"))).toEqual(["Show details", "Focus here"])
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
    fireEvent.contextMenu(card(`foreign:${E53}`))
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("a class taken from a built-on data model can only be removed again", async () => {
    const E21 = "http://www.cidoc-crm.org/cidoc-crm/E21_Person"
    store.set("person", cls("person", "Person", ["actor", E21]))
    store.set(E21, cls(E21, "E21 Person", ["thing"]))
    const imports = [{ project: "crm", version: "1.0", title: { en: "CRM" } }]
    await open(projectFixture({ slug: "onto", origin: "reused", role: "editor", imports }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Show classes of the data models this builds on" }))
    await waitFor(() => expect(nodeEl(E21)).not.toBeNull())
    expect(items(await rightClick(E21))).toEqual(["Show details", "Focus here", "Remove from this data model…"])
  })

  it("in the graph view the detail panel keeps only “Edit”; the list view keeps every action", async () => {
    await open(EDITOR, "/?item=person")
    const panel = await screen.findByRole("dialog", { name: "Person" })
    expect(within(panel).getByRole("button", { name: "Edit" })).toBeInTheDocument()
    for (const name of ["New child here", "Add property", "More actions for this entry"])
      expect(within(panel).queryByRole("button", { name })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "List", ...hidden }))
    const list = await screen.findByRole("dialog", { name: "Person" })
    expect(await within(list).findByRole("button", { name: "New child here" })).toBeInTheDocument()
    expect(within(list).getByRole("button", { name: "Add property" })).toBeInTheDocument()
    expect(within(list).getByRole("button", { name: "More actions for this entry" })).toBeInTheDocument()
  })
})
