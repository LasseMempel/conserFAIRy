import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { recordRdf } from "@/api/app/sdk.gen"
import { EntryRdf } from "@/components/entry-rdf"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

describe("EntryRdf (WP-212)", () => {
  it("renders the record's Turtle as text, never as HTML, with a download per format", async () => {
    const turtle = '<x> rdfs:label "<img src=x onerror=alert(1)><b>bold</b>" .'
    vi.mocked(recordRdf).mockResolvedValue({ data: turtle } as never)
    const { container } = renderWithProviders(<EntryRdf slug="doc" entry={{ record: "AB12CD" }} />)
    const pre = await screen.findByText(turtle)
    expect(pre.tagName).toBe("PRE")
    expect(container.querySelector("img, b")).toBeNull()
    expect(vi.mocked(recordRdf).mock.calls[0][0]).toMatchObject({ path: { slug: "doc", record_id: "AB12CD" } })
    expect(screen.getByRole("link", { name: "Download as linked data (Turtle)" })).toHaveAttribute(
      "href",
      "/api/projects/doc/records/AB12CD/rdf?format=ttl"
    )
  })
})
