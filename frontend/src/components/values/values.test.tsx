import { fireEvent, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CopyButton } from "@/components/values/copy-button"
import { ExternalLink } from "@/components/values/external-link"
import { LangText } from "@/components/values/lang-text"
import { renderWithProviders } from "@/test/render"

describe("ExternalLink", () => {
  it("links http(s) URIs safely", () => {
    renderWithProviders(<ExternalLink href="https://example.org/x" />)
    const link = screen.getByRole("link", { name: /example\.org/ })
    expect(link).toHaveAttribute("href", "https://example.org/x")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
  })

  it("renders other schemes as text, never as a link", () => {
    renderWithProviders(<ExternalLink href="javascript:alert(1)" />)
    expect(screen.queryByRole("link")).toBeNull()
    expect(screen.getByText("javascript:alert(1)")).toBeInTheDocument()
  })
})

describe("LangText", () => {
  it("shows the UI language value", () => {
    renderWithProviders(<LangText value={{ de: "Haus", en: "House" }} />)
    expect(screen.getByText("House")).not.toHaveClass("italic")
  })

  it("marks a fallback value", () => {
    renderWithProviders(<LangText value={{ de: "Haus" }} />)
    expect(screen.getByText("Haus")).toHaveClass("italic")
    expect(screen.getByText("Haus")).toHaveAttribute("lang", "de")
  })

  it("shows a placeholder for an empty map", () => {
    renderWithProviders(<LangText value={{}} />)
    expect(screen.getByText("—")).toBeInTheDocument()
  })
})

describe("CopyButton", () => {
  it("copies the value", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    renderWithProviders(<CopyButton value="https://example.org/x" />)
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument())
    expect(writeText).toHaveBeenCalledWith("https://example.org/x")
  })
})
