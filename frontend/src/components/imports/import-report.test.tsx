import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ImportReport, ImportSummary } from "@/components/imports/import-report"
import { renderWithProviders } from "@/test/render"

describe("ImportReport", () => {
  it("labels known keys and shows unknown keys raw", () => {
    renderWithProviders(<ImportReport report={{ concepts: 1024, brand_new_key: "x" }} />)
    expect(screen.getByText("Concepts")).toBeInTheDocument()
    expect(screen.getByText("1024")).toBeInTheDocument()
    expect(screen.getByText("brand_new_key")).toBeInTheDocument()
  })

  it("truncates lists and uses the backend total", () => {
    const items = Array.from({ length: 12 }, (_, i) => `term-${i}`)
    renderWithProviders(<ImportReport report={{ external_terms: items, external_terms_total: 40 }} />)
    expect(screen.getByText("term-9")).toBeInTheDocument()
    expect(screen.queryByText("term-10")).toBeNull()
    expect(screen.getByText("… and 30 more")).toBeInTheDocument()
    expect(screen.queryByText("external_terms_total")).toBeNull()
  })

  it("renders nested objects, warnings and safe links", () => {
    renderWithProviders(
      <ImportReport
        report={{
          license: { found: "https://creativecommons.org/licenses/by/4.0/", warning: "Check the license." },
          imports: [{ iri: "javascript:alert(1)", status: "unresolved" }],
        }}
      />
    )
    expect(screen.getByRole("link", { name: /creativecommons/ })).toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent("Check the license.")
    expect(screen.getByText("javascript:alert(1)").closest("a")).toBeNull()
  })

  it("shows empty values as none", () => {
    renderWithProviders(<ImportReport report={{ unsupported: [], notes: {} }} />)
    expect(screen.getAllByText("—")).toHaveLength(2)
  })

  it('says in plain words that the file names no license (W-3: no raw "unknown")', () => {
    renderWithProviders(<ImportSummary report={{ concepts: 3, license: { found: "unknown", warning: "Check." } }} />)
    expect(screen.getByText(/No license found in the file/)).toBeInTheDocument()
    expect(screen.queryByText("unknown")).toBeNull()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("notes an import that resolved to another version than the file names (WP-120)", () => {
    const imports = [
      {
        iri: "http://www.cidoc-crm.org/cidoc-crm/7.1.2/",
        status: "other_version",
        project: "cidoc-crm",
        version: "7.1.3",
      },
      { iri: "http://www.cidoc-crm.org/extensions/crmsci/3.2/", status: "resolved", project: "crmsci", version: "3.2" },
    ]
    renderWithProviders(<ImportSummary report={{ classes: 1, imports }} />)
    expect(
      screen.getByText("Builds on another version of “cidoc-crm” than the file names: version 7.1.3 is used.")
    ).toBeInTheDocument()
    expect(screen.queryByText(/crmsci/)).toBeNull()
    expect(screen.queryByText(/http/)).toBeNull()
  })
})
