import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import "@/i18n"
import { AppFooter } from "@/components/app-footer"
import { SignInPrivacyNotice } from "@/components/privacy/privacy-link"
import { renderWithProviders } from "@/test/render"
import { resolveTheme } from "@/themes"

const INSTANCE = resolveTheme("nfdi4objects")
const NEUTRAL = resolveTheme("neutral")
const NEUTRAL_WITH_PAGE = { ...NEUTRAL, credits: { ...NEUTRAL.credits, privacy: "https://example.org/privacy" } }

describe("privacy links per theme (WP-108)", () => {
  it("instance theme: footer and sign-in line go to the own page, the imprint stays external", () => {
    renderWithProviders(
      <>
        <AppFooter current={INSTANCE} />
        <SignInPrivacyNotice current={INSTANCE} />
      </>
    )
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy")
    expect(screen.getByRole("link", { name: "Sign-in with ORCID — privacy notice" })).toHaveAttribute(
      "href",
      "/privacy"
    )
    expect(screen.getByRole("link", { name: "Impressum" })).toHaveAttribute("href", "https://www.leiza.de/impressum")
  })

  it("neutral theme: no privacy link", () => {
    renderWithProviders(
      <>
        <AppFooter current={NEUTRAL} />
        <SignInPrivacyNotice current={NEUTRAL} />
      </>
    )
    expect(screen.queryByRole("link", { name: /privacy|Datenschutz/i })).toBeNull()
    expect(screen.getByRole("link", { name: "Source code" })).toBeInTheDocument()
  })

  it("theme without a text but with credits.privacy: external link", () => {
    renderWithProviders(
      <>
        <AppFooter current={NEUTRAL_WITH_PAGE} />
        <SignInPrivacyNotice current={NEUTRAL_WITH_PAGE} />
      </>
    )
    expect(screen.getByRole("link", { name: "Datenschutz" })).toHaveAttribute("href", "https://example.org/privacy")
    expect(screen.getByRole("link", { name: "Sign-in with ORCID — privacy notice" })).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    )
  })
})
