import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ProjectOverview } from "@/components/project/project-overview"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: () => sessionFixture(true) }))

/** ADR-0023: no web addresses, CURIEs or CRM codes in the default view of tier-1 screens. */
const TECHNICAL = /https?:|\b[a-z]+:[A-Z]\w+|\b[EP]\d+[a-z]?_|\bslug\b|[Nn]amespace|\bURI\b|SHACL|SKOS|OWL/

const REPORT = {
  mode: "frozen",
  fields: 150,
  sections: 29,
  groups: 4,
  bindings: 4,
  profile: "https://www.w3id.org/conservation/terms/shapes",
  default_class: "https://www.w3id.org/conservation/terms/ontology/Dokumentation",
  unsupported: [],
  license: { found: "https://creativecommons.org/licenses/by/4.0/", warning: "You are responsible … (ADR-0020)." },
}

describe("ProjectOverview (tier 1)", () => {
  it("documentation: form version and plain facts; web address only in the technical details", async () => {
    const project = projectFixture({
      kind: "documentation",
      origin: "new",
      role: "viewer",
      license: "https://creativecommons.org/licenses/by/4.0/",
      pinned_profile: { project: "kur-form", version: "0.3", title: { en: "KuR standard profile" } },
    })
    const { container } = renderWithProviders(<ProjectOverview project={project} />)
    expect(screen.getByText("KuR standard profile")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "CC BY 4.0" })).toBeInTheDocument()
    expect(screen.getByText("German, English")).toBeInTheDocument()
    expect(container).not.toHaveTextContent(TECHNICAL)
    await userEvent.click(screen.getByRole("button", { name: "Technical details" }))
    expect(screen.getByText("https://example.org/kur")).toBeInTheDocument()
  })

  it("fixed form: plain summary of the import, one main action, the full report closed", async () => {
    const project = projectFixture({ kind: "profile", origin: "frozen", import_report: REPORT })
    const { container } = renderWithProviders(<ProjectOverview project={project} />)
    expect(screen.getByText("Imported: 150 fields in 29 sections")).toBeInTheDocument()
    expect(screen.getByText("This form is fixed. To add or change fields, make your own copy.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Make my own copy" })).toBeInTheDocument()
    expect(container).not.toHaveTextContent(TECHNICAL)
    await userEvent.click(screen.getByRole("button", { name: "Technical details" }))
    expect(screen.getByText("Import report")).toBeInTheDocument()
  })

  it("data model: names the published versions it builds on; version web address only in the technical details (WP-095)", async () => {
    const project = projectFixture({
      kind: "ontology",
      version_iri: "https://www.w3id.org/conserfairy/onto/version/2",
      imports: [
        {
          project: "kur",
          version: "0.2",
          title: { en: "KuR data model" },
          version_iri: "https://www.w3id.org/conserfairy/kur/version/0.2",
        },
      ],
    })
    const { container } = renderWithProviders(<ProjectOverview project={project} />)
    expect(screen.getByText("Builds on")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "KuR data model" })).toHaveAttribute("href", "/p/kur")
    expect(screen.getByText("version 0.2")).toBeInTheDocument()
    expect(container).not.toHaveTextContent(TECHNICAL)
    await userEvent.click(screen.getByRole("button", { name: "Technical details" }))
    expect(screen.getByText("https://www.w3id.org/conserfairy/onto/version/2")).toBeInTheDocument()
  })
})
