import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  entryGraph,
  getProject,
  getRecord,
  getResource,
  listRecords,
  recordSchema,
  registryProperties,
} from "@/api/app/sdk.gen"
import type { GraphOut, RecordOut } from "@/api/app/types.gen"
import { RecordList } from "@/components/records/record-list"
import { invalidateGraphs } from "@/hooks/use-neighbourhood"
import fixture from "@/test/fixtures/record-schemas.json"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const DOC = "https://example.org/onto/Doc"
const PINNED = { project: "kur-standard", version: "0.2", title: { en: "KuR profile" }, class_forms: [{ uri: DOC }] }
const doc = () =>
  projectFixture({ slug: "doc", kind: "documentation", role: "editor", pinned_profile: PINNED as never })
const TECHNICAL = /https?:|\bURI\b|\b[a-z]+:[A-Z]\w+|\b[EP]\d+\b|\^/

const GLASS = "https://voc.example/t/GLASSS"
const WEB = "https://museum.example/obj/1"
const node = (
  id: string,
  name: string | null,
  kind: string,
  outer?: { slug: string | null; local_id: string | null }
) => ({
  id,
  name,
  kind,
  outside: Boolean(outer),
  slug: outer?.slug ?? null,
  local_id: outer?.local_id ?? null,
})
const line = (source: string, target: string, name: string | null, label: string | null = null) => ({
  source,
  target,
  property: `https://example.org/onto/${name ?? label}`,
  inverse: false,
  name,
  label: label ? { en: label } : null,
})

/** The vase links to the lid, a term, a web address and a record elsewhere; the term is used by the vase, a bowl and a record of
 * another project. */
const GRAPHS: Record<string, GraphOut> = {
  // The whole project is asked first; this one is too large, so the graph starts on the record the server picks (WP-234 D5, D6).
  "doc:": {
    start: "VASE22",
    truncated: true,
    too_large: true,
    nodes: [node("VASE22", "Vase", "record")],
    lines: [],
  } as GraphOut,
  "doc:VASE22": {
    start: "VASE22",
    truncated: false,
    nodes: [
      node("VASE22", "Vase", "record"),
      node("LDZZ22", "Lid", "record"),
      node(GLASS, "Glass", "term", { slug: "voc", local_id: "GLASSS" }),
      node(WEB, null, "address", { slug: null, local_id: null }),
      node("https://other.example/RECRRR", "Loan copy", "record", { slug: "other", local_id: "RECRRR" }),
    ],
    lines: [
      line("VASE22", "LDZZ22", null, "has part"),
      line("VASE22", GLASS, null, "material"),
      line("VASE22", WEB, "seeAlso"),
      line("VASE22", "https://other.example/RECRRR", "sameAs"),
    ],
  } as GraphOut,
  "doc:LDZZ22": {
    start: "LDZZ22",
    truncated: false,
    nodes: [node("LDZZ22", "Lid", "record"), node("VASE22", "Vase", "record")],
    lines: [line("VASE22", "LDZZ22", null, "has part")],
  } as GraphOut,
  "voc:GLASSS": {
    start: "GLASSS",
    truncated: false,
    nodes: [
      node("GLASSS", "Glass", "term"),
      node("https://doc.example/VASE22", "Vase", "record", { slug: "doc", local_id: "VASE22" }),
      node("https://doc.example/BOWL22", "Bowl", "record", { slug: "doc", local_id: "BOWL22" }),
      node("https://other.example/CUPPPP", "Foreign cup", "record", { slug: "other", local_id: "CUPPPP" }),
    ],
    lines: [
      line("https://doc.example/VASE22", "GLASSS", null, "material"),
      line("https://doc.example/BOWL22", "GLASSS", null, "material"),
      line("https://other.example/CUPPPP", "GLASSS", null, "material"),
    ],
  } as GraphOut,
}

const record = (id: string, label: string, data: Record<string, unknown>, updated: string): RecordOut => ({
  id,
  type: DOC,
  data,
  issues: [],
  label,
  status: "active",
  created_by: "Jane",
  created_at: updated,
  updated_at: updated,
})
const VASE = record(
  "VASE22",
  "Vase",
  { name: "Vase", note: "Blue glaze", count: 3, flag: true, unit: "http://qudt.org/vocab/unit/M", site: WEB },
  "2026-11-20T10:00:00Z"
)
const LID = record("LDZZ22", "Lid", { name: "Lid", note: "Cracked" }, "2026-11-10T10:00:00Z")

beforeEach(() => {
  // jsdom does not lay out SVG; React Flow measures edge labels with getBBox.
  const svg = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect }
  svg.getBBox ??= () => ({ x: 0, y: 0, width: 40, height: 12 }) as DOMRect
  window.localStorage.clear()
  vi.mocked(recordSchema).mockImplementation(async (options) => ({ data: fixture[options.query!.kind!] }) as never)
  vi.mocked(getProject).mockResolvedValue({ data: doc(), response: { status: 200 } } as never)
  vi.mocked(listRecords).mockImplementation(
    async ({ query }) => ({ data: query?.q ? { count: 1, items: [LID] } : { count: 2, items: [VASE, LID] } }) as never
  )
  vi.mocked(getRecord).mockImplementation(
    async ({ path }) => ({ data: path.record_id === "VASE22" ? VASE : LID }) as never
  )
  vi.mocked(entryGraph).mockImplementation(
    async ({ path, query }) => ({ data: GRAPHS[`${path.slug}:${query?.id ?? ""}`] }) as never
  )
  vi.mocked(getResource).mockResolvedValue({
    data: {
      local_id: "GLASSS",
      uri: GLASS,
      type: "skos:Concept",
      status: "active",
      data: { prefLabel: { en: "Glass" } },
    },
  } as never)
  vi.mocked(registryProperties).mockResolvedValue({ data: [] } as never)
})

// React Flow keeps nodes out of the accessibility tree until it has measured them (never in jsdom): node queries pass `hidden`.
const canvas = () => screen.findByRole("region", { name: "Graph of the records" }, { timeout: 5000 })
const showGraph = async () => {
  renderWithProviders(<RecordList project={doc()} />)
  await userEvent.click(await screen.findByRole("button", { name: "Graph" }))
  return canvas()
}
const graphCalls = () =>
  vi.mocked(entryGraph).mock.calls.map(([options]) => `${options.path.slug}:${options.query?.id ?? ""}`)
const depths = () => vi.mocked(entryGraph).mock.calls.map(([options]) => options.query?.depth)
const menuItem = async (label: string, item: string) => {
  await userEvent.click(within(await canvas()).getByRole("button", { name: `Actions for ${label}`, hidden: true }))
  await userEvent.click(await screen.findByRole("menuitem", { name: item }))
}

describe("Records page graph (WP-231)", () => {
  it("shows the table first; the graph is a choice remembered per project (D2)", async () => {
    const { unmount } = renderWithProviders(<RecordList project={doc()} />)
    expect(await screen.findByRole("link", { name: "Vase" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(screen.getByRole("button", { name: "Graph" }))
    expect(await canvas()).toBeInTheDocument()
    unmount()

    renderWithProviders(<RecordList project={doc()} />)
    expect(await canvas()).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Graph" })).toHaveAttribute("aria-pressed", "true")
  })

  it("a project too large to show at once starts on its most connected record with 2 steps and a note (WP-234 D5, D6)", async () => {
    const region = await showGraph()
    expect(graphCalls()).toEqual(["doc:", "doc:VASE22"])
    expect(depths()).toEqual([undefined, 2])
    expect(screen.getByRole("button", { name: "2 steps" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("status")).toHaveTextContent("too large to show at once (more than 500). Pick a record")
    expect(await within(region).findByRole("button", { name: "Lid", hidden: true })).toBeInTheDocument()
    expect(within(region).getByRole("button", { name: "Glass", hidden: true })).toBeInTheDocument()
    expect(within(region).getByText("Loan copy")).toBeInTheDocument()
    expect(within(region).getAllByText("in another project")).toHaveLength(2) // the term and the record elsewhere
    expect(within(region).getByText("Web address")).toBeInTheDocument()
    expect(within(region).getByText("The same thing")).toBeInTheDocument()
    expect(within(region).getByText("material")).toBeInTheDocument()
    await waitFor(() => expect(region).toHaveTextContent("Note: Blue glaze"))
    expect(document.body).not.toHaveTextContent(TECHNICAL)
    expect(document.body).not.toHaveTextContent("VASE22")
  })

  it("shows the leaves of the focused record only: plain values, choices by their label, no addresses (D3)", async () => {
    const region = await showGraph()
    await waitFor(() => expect(region).toHaveTextContent("Count: 3"))
    expect(region).toHaveTextContent("Flag: Yes")
    expect(region).toHaveTextContent("Unit: metre")
    expect(region).not.toHaveTextContent("Site:")
    expect(region).not.toHaveTextContent("Cracked")
  })

  it("moves the focus on a click and fetches that neighbourhood; the trail leads back", async () => {
    const region = await showGraph()
    await userEvent.click(await within(region).findByRole("button", { name: "Lid", hidden: true }))
    await waitFor(() => expect(graphCalls()).toEqual(["doc:", "doc:VASE22", "doc:LDZZ22"]))
    await waitFor(async () => expect(await canvas()).toHaveTextContent("Note: Cracked"))
    expect(await canvas()).not.toHaveTextContent("Blue glaze")
    const trail = screen.getByRole("navigation", { name: "Earlier focuses" })
    await userEvent.click(within(trail).getByRole("button", { name: "Vase", hidden: true }))
    await waitFor(async () => expect(await canvas()).toHaveTextContent("Note: Blue glaze"))
  })

  it("a term shows the records of this project that use it, not those of other projects", async () => {
    const region = await showGraph()
    await userEvent.click(await within(region).findByRole("button", { name: "Glass", hidden: true }))
    await waitFor(() => expect(graphCalls()).toContain("voc:GLASSS"))
    const term = await canvas()
    expect(await within(term).findByRole("button", { name: "Bowl", hidden: true })).toBeInTheDocument()
    expect(within(term).getByRole("button", { name: "Vase", hidden: true })).toBeInTheDocument()
    expect(within(term).queryByText("Foreign cup")).toBeNull()
  })

  it("finds any record of the project in the search, not only the drawn ones", async () => {
    await showGraph()
    await userEvent.type(screen.getByRole("combobox", { name: "Find in the graph" }), "li")
    await userEvent.click(await screen.findByRole("option", { name: "Lid" }))
    await waitFor(() => expect(graphCalls()).toContain("doc:LDZZ22"))
    expect(vi.mocked(listRecords).mock.calls.some(([options]) => options.query?.q === "li")).toBe(true)
  })

  it("opens a readable outer node's page; a web address shows in the technical details only", async () => {
    const { router } = renderWithProviders(<RecordList project={doc()} />)
    await userEvent.click(await screen.findByRole("button", { name: "Graph" }))
    await menuItem("Web address", "Open")
    expect(await screen.findByText(WEB)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Technical details" })).toBeInTheDocument()

    await menuItem("Glass", "Open")
    expect(router.state.location.pathname).toBe("/p/voc/concepts")
    expect(router.state.location.search).toBe("?item=GLASSS")
  })
})

/** A project that fits under the cap: the vase and the lid linked, a bell linked to nothing. */
const WHOLE = {
  start: null,
  truncated: false,
  too_large: false,
  nodes: [node("VASE22", "Vase", "record"), node("LDZZ22", "Lid", "record"), node("BELL22", "Bell", "record")],
  lines: [line("VASE22", "LDZZ22", null, "has part")],
} as GraphOut

describe("Records page graph: steps and the whole project (WP-234)", () => {
  it("shows a whole project that fits, unlinked records too, without a focus; a record focuses, Whole project goes back", async () => {
    vi.mocked(entryGraph).mockImplementation(
      async ({ path, query }) => ({ data: query?.id ? GRAPHS[`${path.slug}:${query.id}`] : WHOLE }) as never
    )
    const region = await showGraph()
    expect(await within(region).findByRole("button", { name: "Bell", hidden: true })).toBeInTheDocument()
    expect(within(region).getByRole("button", { name: "Vase", hidden: true })).toBeInTheDocument()
    expect(screen.queryByRole("navigation", { name: "Earlier focuses" })).toBeNull()
    expect(screen.queryByRole("status")).toBeNull()
    expect(document.body).not.toHaveTextContent(TECHNICAL)
    await userEvent.click(within(region).getByRole("button", { name: "Lid", hidden: true }))
    await waitFor(() => expect(graphCalls()).toEqual(["doc:", "doc:LDZZ22"]))
    expect(screen.getByRole("navigation", { name: "Earlier focuses" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Whole project" }))
    expect(await within(await canvas()).findByRole("button", { name: "Bell", hidden: true })).toBeInTheDocument()
    expect(screen.queryByRole("navigation", { name: "Earlier focuses" })).toBeNull()
  })

  it("chooses 1, 2, 3 steps or All around the focus; each is its own request", async () => {
    await showGraph()
    const steps = screen.getByRole("group", { name: "How far around the focus" })
    expect(
      within(steps)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["1 step", "2 steps", "3 steps", "All"])
    await userEvent.click(within(steps).getByRole("button", { name: "3 steps" }))
    await userEvent.click(within(steps).getByRole("button", { name: "All" }))
    await waitFor(() => expect(depths()).toEqual([undefined, 2, 3, 50]))
    expect(within(steps).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true")
  })

  it("Whole project of a project too large to show at once shows the note instead of a cut picture (D5)", async () => {
    await showGraph()
    await userEvent.click(screen.getByRole("button", { name: "Whole project" }))
    await waitFor(() => expect(screen.queryByRole("region", { name: "Graph of the records" })).toBeNull())
    expect(screen.getByRole("status")).toHaveTextContent("too large to show at once")
  })

  it("a cut neighbourhood says what was left out and how to see more", async () => {
    vi.mocked(entryGraph).mockImplementation(async ({ path, query }) => {
      const graph = GRAPHS[`${path.slug}:${query?.id ?? ""}`]
      return { data: query?.id === "LDZZ22" ? { ...graph, truncated: true } : graph } as never
    })
    const region = await showGraph()
    await userEvent.click(await within(region).findByRole("button", { name: "Lid", hidden: true }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Only the nearest 500 are shown"))
    expect(screen.getByRole("status")).toHaveTextContent("Choose fewer steps")
  })

  it("refetches the shown graph after a record was saved", async () => {
    vi.mocked(entryGraph).mockResolvedValue({ data: WHOLE } as never)
    const { queryClient } = renderWithProviders(<RecordList project={doc()} />)
    await userEvent.click(await screen.findByRole("button", { name: "Graph" }))
    await canvas()
    expect(graphCalls()).toEqual(["doc:"])
    await invalidateGraphs(queryClient) // what a record save runs (invalidateRecords)
    await waitFor(() => expect(graphCalls()).toEqual(["doc:", "doc:"]))
  })
})

const SITE = "https://example.org/onto/Site"
const INSTITUTION = "https://example.org/onto/Institution"
const FORMS = {
  ...PINNED,
  class_forms: [
    { uri: SITE, label: { en: "Sites" } },
    { uri: INSTITUTION, label: { en: "Institutions" } },
  ],
}
const sitesProject = () =>
  projectFixture({ slug: "doc", kind: "documentation", role: "editor", pinned_profile: FORMS as never })
const typed = (type: string, id: string, label: string) => ({ ...record(id, label, {}, "2026-11-20T10:00:00Z"), type })
const BY_CLASS: Record<string, RecordOut[]> = {
  [SITE]: [typed(SITE, "SITEAA", "Castle"), typed(SITE, "SITEBB", "Quarry"), typed(SITE, "SITECC", "Villa")],
  [INSTITUTION]: [typed(INSTITUTION, "INSTDD", "Museum"), typed(INSTITUTION, "INSTEE", "Archive")],
}
/** Two sites and an institution linked, a site and an institution sharing a term, a site with a web address. */
const MIXED = {
  start: null,
  truncated: false,
  too_large: false,
  nodes: [
    node("SITEAA", "Castle", "record"),
    node("SITEBB", "Quarry", "record"),
    node("SITECC", "Villa", "record"),
    node("INSTDD", "Museum", "record"),
    node("INSTEE", "Archive", "record"),
    node(GLASS, "Glass", "term", { slug: "voc", local_id: "GLASSS" }),
    node(WEB, null, "address", { slug: null, local_id: null }),
  ],
  lines: [
    line("SITEAA", "INSTDD", null, "kept by"),
    line("SITEBB", GLASS, null, "material"),
    line("INSTEE", GLASS, null, "collects"),
    line("SITECC", WEB, "seeAlso"),
  ],
} as GraphOut

describe("Records page graph: side panel (WP-235)", () => {
  beforeEach(() => {
    vi.mocked(getProject).mockResolvedValue({ data: sitesProject(), response: { status: 200 } } as never)
    vi.mocked(listRecords).mockImplementation(async ({ query }) => {
      const all = query?.type ? BY_CLASS[query.type] : [VASE, LID]
      return { data: { count: all.length, items: all.slice(0, query?.limit ?? 50) } } as never
    })
    vi.mocked(entryGraph).mockImplementation(async ({ query }) => {
      if (!query?.id) return { data: MIXED } as never
      const focus = MIXED.nodes.find((n) => n.id === query.id)!
      return { data: { start: query.id, truncated: false, nodes: [focus], lines: [] } } as never
    })
  })

  const openPanel = async () => {
    renderWithProviders(<RecordList project={sitesProject()} />)
    await userEvent.click(await screen.findByRole("button", { name: "Graph" }))
    await canvas()
    await userEvent.click(screen.getByRole("button", { name: "List" }))
    return screen.getByRole("complementary", { name: "List of the graph" })
  }

  it("lists the classes of the form with their counts; the search sits in the panel; no technical text", async () => {
    const panel = await openPanel()
    expect(await within(panel).findByRole("button", { name: "Sites (3)" })).toBeInTheDocument()
    expect(await within(panel).findByRole("button", { name: "Institutions (2)" })).toBeInTheDocument()
    expect(within(panel).getByRole("combobox", { name: "Find in the graph" })).toBeInTheDocument()
    const types = vi.mocked(listRecords).mock.calls.flatMap(([options]) => options.query?.type ?? [])
    expect(new Set(types)).toEqual(new Set([SITE, INSTITUTION]))
    expect(document.body).not.toHaveTextContent(TECHNICAL)
  })

  it("opening a class lists its records; a pick focuses that record in the graph", async () => {
    const panel = await openPanel()
    await userEvent.click(await within(panel).findByRole("button", { name: "Sites (3)" }))
    await userEvent.click(await within(panel).findByRole("button", { name: "Quarry" }))
    await waitFor(() => expect(graphCalls()).toContain("doc:SITEBB"))
    expect(within(panel).getByRole("button", { name: "Quarry" })).toHaveAttribute("aria-current", "true")
    expect(screen.getByRole("navigation", { name: "Earlier focuses" })).toHaveTextContent("Quarry")
  })

  it("hides a class's records and their lines; showing it again brings them back", async () => {
    const panel = await openPanel()
    const region = await canvas()
    expect(within(region).getByText("kept by")).toBeInTheDocument()
    const eye = await within(panel).findByRole("button", { name: "Hide Institutions in the graph" })
    await userEvent.click(eye)
    await waitFor(async () =>
      expect(within(await canvas()).queryByRole("button", { name: "Museum", hidden: true })).toBeNull()
    )
    const hidden = await canvas()
    expect(within(hidden).queryByRole("button", { name: "Archive", hidden: true })).toBeNull()
    expect(within(hidden).queryByText("kept by")).toBeNull()
    expect(within(hidden).getByRole("button", { name: "Castle", hidden: true })).toBeInTheDocument()
    await userEvent.click(eye)
    expect(await within(await canvas()).findByRole("button", { name: "Museum", hidden: true })).toBeInTheDocument()
  })

  it("hides vocabulary terms and web addresses with one switch", async () => {
    await openPanel()
    expect(within(await canvas()).getByRole("button", { name: "Glass", hidden: true })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("checkbox", { name: "Show vocabulary terms and outside links" }))
    const region = await canvas()
    expect(within(region).queryByRole("button", { name: "Glass", hidden: true })).toBeNull()
    expect(within(region).queryByText("Web address")).toBeNull()
    expect(within(region).queryByText("material")).toBeNull()
    expect(within(region).getByRole("button", { name: "Quarry", hidden: true })).toBeInTheDocument()
  })
})
