import { act, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { changeLanguage } from "@/i18n"
import de from "@/i18n/de.json"
import en from "@/i18n/en.json"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { renderWithProviders } from "@/test/render"

function keys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`]
  )
}

describe("i18n", () => {
  it("de and en define the same keys", () => {
    expect(keys(de).sort()).toEqual(keys(en).sort())
  })

  it("renders a component in en and de", async () => {
    renderWithProviders(<NotFoundPage />)
    expect(screen.getByText("Not found")).toBeInTheDocument()
    await act(() => changeLanguage("de"))
    expect(screen.getByText("Nicht gefunden")).toBeInTheDocument()
    expect(document.documentElement.lang).toBe("de")
  })
})
