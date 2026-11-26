import { afterEach, describe, expect, it, vi } from "vitest"
import { ProjectOwners } from "@/components/projects/project-owners"
import { renderWithProviders } from "@/test/render"

describe("ProjectOwners", () => {
  afterEach(() => vi.restoreAllMocks())

  it("names two owners with the same name and no ORCID iD without a key clash", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const owners = [
      { name: "Anna M.", orcid: null },
      { name: "Anna M.", orcid: null },
    ]
    const { container } = renderWithProviders(<ProjectOwners owners={owners} />)
    expect(container.querySelector("[data-owners]")?.textContent).toBe("Anna M., Anna M.")
    expect(error.mock.calls.flat().join(" ")).not.toMatch(/same key/)
  })
})
