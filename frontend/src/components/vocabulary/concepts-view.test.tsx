import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { listReleases, listResources, registryProperties, resourceTree } from "@/api/app/sdk.gen"
import { ReleaseList } from "@/components/project/release-list"
import { ConceptsView } from "@/components/vocabulary/concepts-view"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const PROJECT = projectFixture({ slug: "thes", kind: "vocabulary" })
const concept = (id: string, label: Record<string, string>, broader?: string) => ({
  local_id: id,
  uri: `https://example.org/${id}`,
  type: "skos:Concept",
  status: "active",
  replaced_by: null,
  data: { prefLabel: label, ...(broader ? { broader: { ref: broader } } : {}), definition: { de: `Def ${id}` } },
  created_at: "",
  updated_at: "",
})

beforeEach(() => {
  vi.mocked(registryProperties).mockResolvedValue({
    data: [
      {
        name: "prefLabel",
        iri: "skos:prefLabel",
        group: "skos",
        kind: "literal",
        lang: true,
        multi: false,
        visible: true,
        derived: false,
        csv_header: "prefLabel",
      },
      {
        name: "broader",
        iri: "skos:broader",
        group: "skos",
        kind: "ref",
        lang: false,
        multi: false,
        visible: true,
        derived: false,
        csv_header: "broader",
      },
    ],
  } as never)
  vi.mocked(listResources).mockImplementation(async (options) => {
    const offset = options.query?.offset ?? 0
    return {
      data: {
        count: 120,
        items: [concept(`C${offset}`, { de: `Konzept ${offset}` }, "R"), concept("R", { de: "Wurzel", en: "Root" })],
      },
    } as never
  })
  vi.mocked(resourceTree).mockResolvedValue({
    data: [{ local_id: "R", label: "Wurzel", parent: null, status: "active" }],
  } as never)
})

afterEach(() => window.localStorage.clear())

describe("ConceptsView", () => {
  it("pages through the table and shows parent labels", async () => {
    renderWithProviders(<ConceptsView project={PROJECT} />)
    expect(await screen.findByText("1–50 of 120")).toBeInTheDocument()
    expect(await screen.findAllByText("Wurzel")).not.toHaveLength(0)
    fireEvent.click(screen.getByRole("button", { name: "Next" }))
    expect(await screen.findByText("51–100 of 120")).toBeInTheDocument()
    expect(vi.mocked(listResources)).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: expect.objectContaining({ offset: 50, limit: 50 }) })
    )
  })

  it("switches the display language and marks fallbacks", async () => {
    renderWithProviders(<ConceptsView project={PROJECT} />)
    expect(await screen.findByText("Root")).toBeInTheDocument()
    expect(screen.getByText("Konzept 0")).toHaveClass("italic")
    fireEvent.click(screen.getByRole("button", { name: "de" }))
    await waitFor(() => expect(screen.getByText("Konzept 0")).not.toHaveClass("italic"))
  })

  it("remembers the tree view per project", async () => {
    renderWithProviders(<ConceptsView project={PROJECT} />)
    fireEvent.click(screen.getByRole("button", { name: "Tree" }))
    expect(await screen.findByRole("tree")).toBeInTheDocument()
    expect(window.localStorage.getItem("conserfairy:view:thes")).toBe("tree")
  })

  it("works when browser storage is blocked", async () => {
    // Only our key: the theme provider reads storage too and is not part of this package.
    const { getItem, setItem } = Storage.prototype
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key: string) {
      if (key.startsWith("conserfairy:")) throw new Error("blocked")
      return getItem.call(this, key)
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key.startsWith("conserfairy:")) throw new Error("blocked")
      setItem.call(this, key, value)
    })
    renderWithProviders(<ConceptsView project={PROJECT} />)
    expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(screen.getByRole("button", { name: "Tree" }))
    expect(await screen.findByRole("tree")).toBeInTheDocument()
  })

  it("lets editors edit cells, but not viewers or a fixed project (WP-123)", async () => {
    const edits = () => screen.queryAllByRole("button", { name: "Edit Broader term" })
    const { unmount } = renderWithProviders(<ConceptsView project={{ ...PROJECT, origin: "new", role: "editor" }} />)
    await waitFor(() => expect(edits()).toHaveLength(2))
    unmount()
    for (const project of [{ ...PROJECT, origin: "new", role: "viewer" }, PROJECT]) {
      const view = renderWithProviders(<ConceptsView project={project as typeof PROJECT} />)
      expect(await screen.findByText("Konzept 0")).toBeInTheDocument()
      expect(edits()).toHaveLength(0)
      view.unmount()
    }
  })

  it("opens the detail panel from the URL", async () => {
    renderWithProviders(<ConceptsView project={PROJECT} />, { route: "/p/thes/concepts?item=R" })
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
  })
})

describe("Vocabulary downloads (WP-036)", () => {
  const formats = [
    ["as linked data (Turtle)", "ttl"],
    ["as linked data (JSON-LD)", "jsonld"],
    ["as a table (CSV)", "csv"],
  ]

  it("the terms page downloads all terms as they are now, in every format", async () => {
    renderWithProviders(<ConceptsView project={PROJECT} />)
    await userEvent.click(screen.getByRole("button", { name: "Download all" }))
    for (const [name, format] of formats)
      expect(screen.getByRole("menuitem", { name })).toHaveAttribute("href", `/api/projects/thes/rdf?format=${format}`)
  })

  it("each version downloads its terms exactly as published, next to JSON", async () => {
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "1.0", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    renderWithProviders(<ReleaseList slug="thes" kind="vocabulary" />)
    await userEvent.click(await screen.findByRole("button", { name: "Download" }))
    for (const [name, format] of formats)
      expect(screen.getByRole("menuitem", { name })).toHaveAttribute(
        "href",
        `/api/projects/thes/releases/1.0/rdf?format=${format}`
      )
    expect(screen.getByRole("menuitem", { name: "as JSON" })).toHaveAttribute("href", "/api/projects/thes/releases/1.0")
  })
})
