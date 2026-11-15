import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import "@/i18n"
import { AppFooter } from "@/components/app-footer"
import { AppTile } from "@/components/branding"
import { renderWithProviders as render } from "@/test/render"
import { applyTheme, brandLogo, resolveTheme, type Publisher } from "@/themes"

const PUBLISHERS: Publisher[] = [
  {
    name: "NFDI4Objects",
    url: "https://www.nfdi4objects.net/",
    logo: { light: "/n4o.png", dark: "/n4o-white.png" },
    height: "h-12",
  },
  {
    name: "LEIZA",
    url: "https://www.leiza.de/",
    logo: { light: "/leiza.png", dark: "/leiza-white.png" },
    height: "h-10",
  },
]

describe("branding", () => {
  it("footer shows each publisher's logo in a light and a dark variant, linked to its site", () => {
    render(<AppFooter current={{ ...resolveTheme("neutral"), publishers: PUBLISHERS }} />)
    expect(screen.getAllByAltText("Logo of NFDI4Objects").map((img) => img.getAttribute("src"))).toEqual([
      "/n4o.png",
      "/n4o-white.png",
    ])
    expect(screen.getAllByAltText("Logo of LEIZA")).toHaveLength(2)
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"))
    expect(hrefs).toEqual(expect.arrayContaining(["https://www.nfdi4objects.net/", "https://www.leiza.de/"]))
  })

  it("instance footer: license and holder, authors on their own line, legal links (WP-073, WP-108)", () => {
    render(<AppFooter current={{ ...resolveTheme("nfdi4objects"), publishers: [] }} />)
    const [license, authors] = screen.getAllByRole("paragraph")
    expect(license).toHaveTextContent("MIT License | Leibniz-Zentrum für Archäologie (LEIZA) 2026")
    expect(authors).toHaveTextContent(/^Lasse Mempel-Länger, Kristina Fischer$/)
    expect(screen.getByRole("link", { name: "Impressum" })).toHaveAttribute("href", "https://www.leiza.de/impressum")
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy")
    expect(screen.getByRole("link", { name: "MIT License" })).toHaveAttribute("rel", "noopener noreferrer")
  })

  it("neutral footer: license line and source link only, no publishers, authors or legal links", () => {
    const neutral = resolveTheme("neutral")
    render(<AppFooter current={neutral} />)
    expect(screen.queryByRole("list")).toBeNull()
    expect(screen.getByText(/MIT License/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Source code" })).toBeInTheDocument()
    expect(screen.queryByText(/Mempel-Länger/)).toBeNull()
    expect(screen.queryByRole("link", { name: "Impressum" })).toBeNull()
  })

  it("app tile shows the app logo with its name", () => {
    render(<AppTile current={resolveTheme("neutral")} />)
    expect(screen.getByAltText("conserFAIRy logo")).toBeInTheDocument()
    expect(screen.getByText("conserFAIRy")).toBeInTheDocument()
  })
})

describe("themes", () => {
  it("falls back to neutral for unknown names", () => {
    expect(resolveTheme("nope").name).toBe("neutral")
    expect(resolveTheme(undefined).name).toBe("neutral")
  })

  it("sets data-theme for instance themes only", () => {
    const root = document.createElement("html")
    applyTheme(resolveTheme("nfdi4objects"), root)
    expect(root.dataset.theme).toBe("nfdi4objects")
    applyTheme(resolveTheme("neutral"), root)
    expect(root.hasAttribute("data-theme")).toBe(false)
  })

  it("finds installed logos, prefers SVG, falls back to the light logo in dark mode, and skips missing ones", () => {
    const files = {
      "./x/brand/a.png": "/a.png",
      "./x/brand/a.svg": "/a.svg",
      "./x/brand/b.png": "/b.png",
      "./x/brand/b-white.png": "/bw.png",
    }
    expect(brandLogo(files, "x", "a")).toEqual({ light: "/a.svg", dark: "/a.svg" })
    expect(brandLogo(files, "x", "b")).toEqual({ light: "/b.png", dark: "/bw.png" })
    expect(brandLogo(files, "x", "c")).toBeUndefined()
  })
})
