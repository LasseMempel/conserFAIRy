import { screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { listOrganisations } from "@/api/app/sdk.gen"
import type { OrganisationOut } from "@/api/app/types.gen"
import { NavOrganisations } from "@/components/nav-organisations"
import { SidebarProvider } from "@/components/ui/sidebar"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const organisation = (segment: string, name: string, role: OrganisationOut["role"]): OrganisationOut => ({
  segment,
  name: { en: name },
  identifiers: [],
  uri: `https://w3id.org/cfy/${segment}/`,
  role,
})

function show(organisations: OrganisationOut[], route = "/") {
  vi.mocked(listOrganisations).mockResolvedValue({ data: organisations } as never)
  return renderWithProviders(
    <SidebarProvider>
      <NavOrganisations />
    </SidebarProvider>,
    { route }
  )
}

describe("NavOrganisations", () => {
  it("lists every organisation the caller belongs to, linked to its page; the current one is active", async () => {
    show(
      [
        organisation("werkstatt", "Conservation workshop", "member"),
        organisation("leiza", "LEIZA", "admin"),
        organisation("other", "Other institute", null),
      ],
      "/o/leiza"
    )
    expect(await screen.findByText("My organisations")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Conservation workshop" })).toHaveAttribute("href", "/o/werkstatt")
    const current = screen.getByRole("link", { name: "LEIZA" })
    expect(current).toHaveAttribute("href", "/o/leiza")
    expect(current).toHaveAttribute("data-active", "true")
    expect(screen.getByRole("link", { name: "Conservation workshop" })).toHaveAttribute("data-active", "false")
    expect(screen.queryByRole("link", { name: "Other institute" })).toBeNull()
  })

  it("shows no group without memberships, also when anonymous (no organisation has a role)", async () => {
    show([organisation("leiza", "LEIZA", null)])
    await waitFor(() => expect(listOrganisations).toHaveBeenCalled())
    expect(screen.queryByText("My organisations")).toBeNull()
    expect(screen.queryByRole("link")).toBeNull()
  })
})
