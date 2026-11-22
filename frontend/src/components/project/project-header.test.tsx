import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ProjectHeader } from "@/components/project/project-header"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

describe("ProjectHeader", () => {
  it("shows title and a plain meta line, no web address (ADR-0023 A3)", () => {
    const { container } = renderWithProviders(<ProjectHeader project={projectFixture()} />)
    expect(screen.getByRole("heading", { name: "KuR ontology" })).toBeInTheDocument()
    expect(screen.getByText("Data model · fixed · only members · published")).toBeInTheDocument()
    expect(container).not.toHaveTextContent(/https?:/)
  })

  it("does not show the mode of projects created in the app", () => {
    renderWithProviders(
      <ProjectHeader project={projectFixture({ kind: "documentation", origin: "new", status: "draft" })} />
    )
    expect(screen.getByText("Documentation · only members · not published yet")).toBeInTheDocument()
  })

  it("names the organisation of an organisation project, linked to its page (WP-185)", () => {
    const organisation = { segment: "werkstatt", name: { en: "Conservation workshop", de: "Werkstatt" } }
    const { container } = renderWithProviders(<ProjectHeader project={projectFixture({ organisation })} />)
    const link = screen.getByRole("link", { name: "Conservation workshop" })
    expect(link).toHaveAttribute("href", "/o/werkstatt")
    expect(container).toHaveTextContent("Data model · fixed · only members · published · Conservation workshop")
    expect(container).not.toHaveTextContent(/https?:|werkstatt/)
  })

  it("offers copy and delete to owners in the menu", async () => {
    renderWithProviders(<ProjectHeader project={projectFixture({ role: "owner" })} />)
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    expect(screen.getByRole("menuitem", { name: "Copy web address" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete project…" }))
    expect(screen.getByRole("alertdialog", { name: "Delete this project?" })).toBeInTheDocument()
  })

  it.each(["editor", "contributor", "viewer", null] as const)("hides delete for role %s", async (role) => {
    renderWithProviders(<ProjectHeader project={projectFixture({ role })} />)
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    expect(screen.getByRole("menuitem", { name: "Copy web address" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Delete project…" })).toBeNull()
  })
})
