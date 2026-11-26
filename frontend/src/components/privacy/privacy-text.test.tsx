import { act, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { changeLanguage } from "@/i18n"
import { safeLinkUrl } from "@/lib/urls"
import { PrivacyPage } from "@/pages/PrivacyPage"
import { renderWithProviders } from "@/test/render"
import { resolveTheme } from "@/themes"
import type { PrivacyText } from "@/themes/privacy"

const TECHNICAL = /https?:|\b[a-z]+:[A-Z]\w+|\b[EP]\d+[a-z]?_|\bslug\b|[Nn]amespace|\bURI\b|SHACL|SKOS|OWL/
const INSTANCE = resolveTheme("nfdi4objects")

function withText(text: Partial<PrivacyText>) {
  const base: PrivacyText = { title: "Privacy notice", approvedOn: null, sections: [] }
  return { ...INSTANCE, privacy: { en: { ...base, ...text } } }
}

describe("PrivacyPage (WP-108)", () => {
  beforeEach(() => act(() => changeLanguage("en")))

  it("renders the instance text in en and de, as a draft until it is approved", async () => {
    renderWithProviders(<PrivacyPage current={INSTANCE} />)
    expect(screen.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeInTheDocument()
    expect(screen.getByText(/Draft — not yet approved/)).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Signing in with ORCID" })).toBeInTheDocument()
    expect(screen.getByText(/at most 14 days/)).toBeInTheDocument()
    await act(() => changeLanguage("de"))
    expect(screen.getByRole("heading", { level: 1, name: "Datenschutzhinweise" })).toBeInTheDocument()
    expect(screen.getByText(/Entwurf — noch nicht/)).toBeInTheDocument()
    expect(screen.getByText(/höchstens 14 Tagen/)).toBeInTheDocument()
  })

  it("says that owners of public projects are shown to everyone with a link to their ORCID record (WP-211)", async () => {
    renderWithProviders(<PrivacyPage current={INSTANCE} />)
    expect(screen.getByText(/your name appears next to its title wherever data models are chosen/)).toBeInTheDocument()
    expect(screen.getByText(/For a public project everyone can see this/)).toBeInTheDocument()
    await act(() => changeLanguage("de"))
    expect(screen.getByText(/mit dem ORCID-Symbol als Link zu Ihrem ORCID-Eintrag/)).toBeInTheDocument()
  })

  it("marks the parts the data protection officer still fills in", () => {
    const { container } = renderWithProviders(<PrivacyPage current={INSTANCE} />)
    const placeholders = container.querySelectorAll("[data-placeholder]")
    expect(placeholders.length).toBeGreaterThanOrEqual(3)
    placeholders.forEach((p) => expect(p).toHaveTextContent(/^To be completed:/))
  })

  it("shows the approval date instead of the draft note once approvedOn is set", () => {
    renderWithProviders(<PrivacyPage current={withText({ approvedOn: "2026-12-01" })} />)
    expect(screen.queryByText(/Draft/)).toBeNull()
    expect(screen.getByText("Approved on December 1, 2026")).toBeInTheDocument()
  })

  it("renders links as plain anchors and unsafe addresses as text; markup stays text", () => {
    const sections = [
      {
        heading: "Links",
        blocks: [
          {
            type: "links" as const,
            links: [
              { label: "Site", href: "https://example.org/" },
              { label: "Mail", href: "mailto:dpo@example.org" },
              { label: "Evil", href: "javascript:alert(1)" },
              { label: "Data", href: "data:text/html,<b>x</b>" },
            ],
          },
          { type: "paragraph" as const, text: "<img src=x onerror=alert(1)>" },
        ],
      },
    ]
    const { container } = renderWithProviders(<PrivacyPage current={withText({ sections })} />)
    const links = within(container.querySelector("article")!).getAllByRole("link")
    expect(links.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("rel")])).toEqual([
      ["Site", "https://example.org/", "noopener noreferrer"],
      ["Mail", "mailto:dpo@example.org", "noopener noreferrer"],
    ])
    expect(screen.getByText("Evil").tagName).toBe("SPAN")
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument()
    expect(container.querySelector("img")).toBeNull()
  })

  it("has no technical text (ADR-0023)", async () => {
    // Per element: the page's text content joins a paragraph ending in ":" with the next list item.
    const { container } = renderWithProviders(<PrivacyPage current={INSTANCE} />)
    const texts = () => [...container.querySelectorAll("h1, h2, p, li")].map((element) => element.textContent)
    expect(texts().filter((text) => TECHNICAL.test(text ?? ""))).toEqual([])
    await act(() => changeLanguage("de"))
    expect(texts().filter((text) => TECHNICAL.test(text ?? ""))).toEqual([])
  })

  it("is not found for a theme without a text", () => {
    renderWithProviders(<PrivacyPage current={resolveTheme("neutral")} />)
    expect(screen.getByText("Not found")).toBeInTheDocument()
  })
})

describe("safeLinkUrl", () => {
  it("allows http(s) and mailto only", () => {
    expect(safeLinkUrl("https://example.org")).toBe("https://example.org/")
    expect(safeLinkUrl("mailto:a@example.org")).toBe("mailto:a@example.org")
    expect(safeLinkUrl("mailto:")).toBeNull()
    expect(safeLinkUrl("javascript:alert(1)")).toBeNull()
    expect(safeLinkUrl("/privacy")).toBeNull()
    expect(safeLinkUrl(undefined)).toBeNull()
  })
})
