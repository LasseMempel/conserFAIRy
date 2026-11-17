import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { recordConnections, resourceConnections } from "@/api/app/sdk.gen"
import type { ConnectionEntry, ConnectionGroup } from "@/api/app/types.gen"
import { ConnectionsSection } from "@/components/connections/connections-section"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const OWL = "http://www.w3.org/2002/07/owl#"
const TECHNICAL = /https?:|www\.|crm:|owl:|skos:|E\d+_|P\d+_/

const entry = (n: number, patch: Partial<ConnectionEntry> = {}): ConnectionEntry => ({
  project_title: { en: "Project A", de: "Projekt A" },
  slug: "a",
  local_id: `object/${n}`,
  label: `Record ${n}`,
  kind: "record",
  ...patch,
})

const group = (patch: Partial<ConnectionGroup>): ConnectionGroup => ({
  property: OWL + "sameAs",
  inverse: false,
  name: "sameAs",
  label: null,
  total: 1,
  entries: [entry(1)],
  ...patch,
})

function respond(groups: ConnectionGroup[]) {
  vi.mocked(recordConnections).mockResolvedValue({ data: { groups } } as never)
  vi.mocked(resourceConnections).mockResolvedValue({ data: { groups } } as never)
}

const USES = group({
  property: "http://www.cidoc-crm.org/cidoc-crm/P2_has_type",
  name: null,
  label: { en: "has type" },
  total: 12,
  entries: Array.from({ length: 12 }, (_, i) => entry(i + 1)),
})

beforeEach(() => respond([]))

describe("ConnectionsSection (WP-162)", () => {
  it("one group per relation in plain words, each entry opening its page with its project", async () => {
    respond([
      group({}),
      group({
        property: OWL + "equivalentClass",
        name: "equivalentClass",
        entries: [entry(2, { kind: "class", slug: "onto", local_id: "https://example.org/onto/Vase", label: "Vase" })],
      }),
    ])
    const { container } = renderWithProviders(<ConnectionsSection slug="b" entry={{ record: "vase/7" }} />)
    const same = await screen.findByRole("group", { name: "The same thing · 1 record" })
    expect(within(same).getByRole("link", { name: "Record 1" })).toHaveAttribute("href", "/p/a/records/object/1")
    expect(within(same).getByText("Project A")).toBeInTheDocument()
    const cls = screen.getByRole("group", { name: "The same class · 1 class" })
    expect(within(cls).getByRole("link", { name: "Vase" })).toHaveAttribute(
      "href",
      "/p/onto/classes?item=https%3A%2F%2Fexample.org%2Fonto%2FVase"
    )
    expect(recordConnections).toHaveBeenCalledWith(
      expect.objectContaining({ path: { slug: "b", record_id: "vase/7" } })
    )
    expect(container.textContent).not.toMatch(TECHNICAL)
  })

  it("a term used in 12 records: 5 listed, 'Show all' lists the rest", async () => {
    respond([USES])
    renderWithProviders(<ConnectionsSection slug="voc" entry={{ resource: "abc123" }} />)
    const used = await screen.findByRole("group", { name: "Used in 12 records" })
    expect(within(used).getByText("as “has type”")).toBeInTheDocument()
    expect(within(used).getAllByRole("link")).toHaveLength(5)
    fireEvent.click(within(used).getByRole("button", { name: "Show all (12)" }))
    expect(within(used).getAllByRole("link")).toHaveLength(12)
    expect(within(used).queryByRole("button")).toBeNull()
    expect(resourceConnections).toHaveBeenCalledWith(
      expect.objectContaining({ path: { slug: "voc" }, query: { local_id: "abc123" } })
    )
  })

  it("more linking entries than the API lists are counted, not hidden", async () => {
    respond([{ ...USES, total: 25, entries: USES.entries.slice(0, 3) }])
    renderWithProviders(<ConnectionsSection slug="voc" entry={{ resource: "abc123" }} />)
    const used = await screen.findByRole("group", { name: "Used in 25 records" })
    expect(within(used).getByText("22 more are not listed here.")).toBeInTheDocument()
  })

  it("a term's 'see also' is not called the same thing", async () => {
    respond([
      group({
        property: "http://www.w3.org/2000/01/rdf-schema#seeAlso",
        name: "seeAlso",
        entries: [entry(1, { kind: "term", local_id: "t1", label: "Clay" })],
      }),
    ])
    renderWithProviders(<ConnectionsSection slug="voc" entry={{ resource: "abc123" }} />)
    const group_ = await screen.findByRole("group", { name: "Used in 1 term" })
    expect(within(group_).getByText("as “See also”")).toBeInTheDocument()
    expect(within(group_).getByRole("link", { name: "Clay" })).toHaveAttribute("href", "/p/a/concepts?item=t1")
  })

  it("is hidden while nothing links to the entry", async () => {
    const { container } = renderWithProviders(<ConnectionsSection slug="b" entry={{ record: "vase/7" }} />)
    await waitFor(() => expect(recordConnections).toHaveBeenCalled())
    expect(screen.queryByRole("heading", { name: "Connections" })).toBeNull()
    expect(container).toBeEmptyDOMElement()
  })
})
