import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import "@/i18n"
import { SiteHeader } from "@/components/site-header"
import { renderWithProviders } from "@/test/render"
import { resolveTheme } from "@/themes"

/** matchMedia whose dark-mode answer can be flipped, with change listeners. */
function mockSystemDark(initial: boolean) {
  const listeners = new Set<() => void>()
  const state = { dark: initial }
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        get matches() {
          return query.includes("dark") && state.dark
        },
        media: query,
        onchange: null,
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList
  )
  return (dark: boolean) =>
    act(() => {
      state.dark = dark
      listeners.forEach((fn) => fn())
    })
}

const isDark = () => document.documentElement.classList.contains("dark")

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.classList.remove("light", "dark")
})

describe("site header (WP-073)", () => {
  it("shows the host portal and the department as links in the instance theme", () => {
    renderWithProviders(<SiteHeader current={resolveTheme("nfdi4objects")} />)
    const url = "https://www.leiza.de/forschung/infrastrukturen/digitale-infrastrukturen"
    expect(screen.getByRole("link", { name: "tools.LEIZA" })).toHaveAttribute("href", url)
    expect(screen.getByRole("link", { name: "LEIZA Department of Scientific IT" })).toHaveAttribute("href", url)
  })

  it("shows only the color mode switch without a host (neutral)", () => {
    renderWithProviders(<SiteHeader current={resolveTheme("neutral")} />)
    expect(screen.queryAllByRole("link")).toHaveLength(0)
    expect(screen.getByRole("button", { name: "Color mode" })).toBeInTheDocument()
  })
})

describe("color mode", () => {
  it("follows the system while nothing is chosen, including later changes", () => {
    const setSystemDark = mockSystemDark(true)
    renderWithProviders(<SiteHeader />)
    expect(isDark()).toBe(true)
    setSystemDark(false)
    expect(isDark()).toBe(false)
  })

  it("the switch sets light, dark and system and stores the choice", async () => {
    const user = userEvent.setup()
    mockSystemDark(true)
    renderWithProviders(<SiteHeader />)
    const choose = async (name: string) => {
      await user.click(screen.getByRole("button", { name: "Color mode" }))
      await user.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name }))
    }
    await choose("Light")
    expect(isDark()).toBe(false)
    expect(localStorage.getItem("theme")).toBe("light")
    await choose("Dark")
    expect(isDark()).toBe(true)
    await choose("System")
    expect(localStorage.getItem("theme")).toBe("system")
    expect(isDark()).toBe(true)
  })

  it("a stored choice wins over the system, and the d key does nothing", async () => {
    const user = userEvent.setup()
    localStorage.setItem("theme", "light")
    mockSystemDark(true)
    renderWithProviders(<SiteHeader />)
    expect(isDark()).toBe(false)
    await user.keyboard("d")
    expect(isDark()).toBe(false)
  })
})
