import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import "@/i18n"
import { AppFooter } from "@/components/app-footer"
import { AppTile, ServiceOf } from "@/components/branding"
import { applyTheme, brandLogo, resolveTheme, type Publisher } from "@/themes"

const PUBLISHERS: Publisher[] = [
  { name: "NFDI4Objects", url: "https://www.nfdi4objects.net/", logo: { light: "/n4o.png", dark: "/n4o-white.png" }, height: "h-12" },
  { name: "LEIZA", url: "https://www.leiza.de/", logo: { light: "/leiza.png", dark: "/leiza-white.png" }, height: "h-10" },
]

describe("branding", () => {
  it("footer shows each publisher's logo in a light and a dark variant, linked to its site", () => {
    render(<AppFooter publishers={PUBLISHERS} />)
    expect(screen.getAllByAltText("Logo of NFDI4Objects").map((img) => img.getAttribute("src"))).toEqual(["/n4o.png", "/n4o-white.png"])
    expect(screen.getAllByAltText("Logo of LEIZA")).toHaveLength(2)
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["https://www.nfdi4objects.net/", "https://www.leiza.de/"])
  })

  it("footer is empty without publishers (neutral theme)", () => {
    const { container } = render(<AppFooter publishers={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("names the consortium only in the NFDI4Objects theme", () => {
    const { container, rerender } = render(<ServiceOf current={resolveTheme("nfdi4objects")} />)
    expect(container).toHaveTextContent("A service of NFDI4Objects")
    rerender(<ServiceOf current={resolveTheme("neutral")} />)
    expect(container).toBeEmptyDOMElement()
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
    const files = { "./x/brand/a.png": "/a.png", "./x/brand/a.svg": "/a.svg", "./x/brand/b.png": "/b.png", "./x/brand/b-white.png": "/bw.png" }
    expect(brandLogo(files, "x", "a")).toEqual({ light: "/a.svg", dark: "/a.svg" })
    expect(brandLogo(files, "x", "b")).toEqual({ light: "/b.png", dark: "/bw.png" })
    expect(brandLogo(files, "x", "c")).toBeUndefined()
  })
})
