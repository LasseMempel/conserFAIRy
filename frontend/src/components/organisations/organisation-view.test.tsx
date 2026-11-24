import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  addOrganisationMember,
  getOrganisation,
  listOrganisationMembers,
  listOrganisations,
  removeOrganisationMember,
} from "@/api/app/sdk.gen"
import type { OrganisationDetailOut, OrganisationMemberOut } from "@/api/app/types.gen"
import { useSession } from "@/hooks/use-session"
import { OrganisationPage } from "@/pages/OrganisationPage"
import { sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const TECHNICAL = /https?:|javascript:|www\.|\/o\/|leiza\b/
const ME = "0000-0002-1825-0097" // sessionFixture's user
const OTHER = "0000-0001-5109-3700"
const MEMBERS: OrganisationMemberOut[] = [
  { orcid: ME, display_name: "Jane Doe", role: "admin", source: "manual" },
  { orcid: OTHER, display_name: "Max Muster", role: "member", source: "manual" },
]

function organisation(patch: Partial<OrganisationDetailOut> = {}): OrganisationDetailOut {
  return {
    segment: "leiza",
    name: { de: "Leibniz-Zentrum für Archäologie", en: "Leibniz Centre for Archaeology" },
    identifiers: ["https://ror.org/05kdb3t35", "https://www.wikidata.org/wiki/Q1830530"],
    uri: "https://w3id.org/conserfairy/leiza/",
    role: null,
    projects: [{ slug: "kur", kind: "vocabulary", title: { en: "KuR thesaurus" } }],
    ...patch,
  }
}

function show(patch: Partial<OrganisationDetailOut> = {}, status = 200) {
  vi.mocked(getOrganisation).mockResolvedValue(
    (status === 200
      ? { data: organisation(patch), response: { status } }
      : { error: {}, response: { status } }) as never
  )
  return renderWithProviders(
    <Routes>
      <Route path="/o/:segment" element={<OrganisationPage />} />
    </Routes>,
    { route: "/o/leiza" }
  )
}

beforeEach(() => {
  vi.mocked(useSession).mockReturnValue(sessionFixture(false) as never)
  vi.mocked(listOrganisationMembers).mockResolvedValue({ data: MEMBERS } as never)
  vi.mocked(listOrganisations).mockResolvedValue({
    data: [{ ...organisation({ role: "member" }), projects: undefined }],
  } as never)
})

describe("OrganisationPage", () => {
  it("shows anyone the name, the identifiers as links and the public projects, without technical text", async () => {
    const { container } = show()
    expect(await screen.findByRole("heading", { level: 1, name: "Leibniz Centre for Archaeology" })).toBeInTheDocument()
    expect(vi.mocked(getOrganisation).mock.calls[0][0]).toMatchObject({ path: { segment: "leiza" } })
    expect(screen.getByRole("link", { name: "ror.org" })).toHaveAttribute("href", "https://ror.org/05kdb3t35")
    expect(screen.getByRole("link", { name: "wikidata.org" })).toHaveAttribute(
      "href",
      "https://www.wikidata.org/wiki/Q1830530"
    )
    expect(screen.getByRole("link", { name: "KuR thesaurus" })).toHaveAttribute("href", "/p/kur")
    expect(screen.getByText("Vocabulary")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Members" })).toBeNull()
    expect(screen.queryByRole("button", { name: "New project" })).toBeNull()
    expect(listOrganisationMembers).not.toHaveBeenCalled()
    expect(container.textContent).not.toMatch(TECHNICAL)
    fireEvent.click(screen.getByRole("button", { name: "Technical details" }))
    expect(screen.getByText("https://w3id.org/conserfairy/leiza/")).toBeInTheDocument()
  })

  it("renders a javascript: identifier as text, never as a link", async () => {
    show({ identifiers: ["javascript:alert(1)"] })
    expect(await screen.findByText("javascript:alert(1)")).toBeInTheDocument()
    expect(screen.getByText("javascript:alert(1)").closest("a")).toBeNull()
    expect(document.querySelector('a[href^="javascript"]')).toBeNull()
  })

  it("says so when there are no public projects yet", async () => {
    show({ projects: [], identifiers: [] })
    expect(await screen.findByText("No public projects yet.")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Listed elsewhere" })).toBeNull()
  })

  it("shows the not-found page for an unknown organisation", async () => {
    show({}, 404)
    expect(await screen.findByText("Not found")).toBeInTheDocument()
  })

  it("hides the members from plain members", async () => {
    vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
    show({ role: "member" })
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Members" })).toBeNull()
    expect(listOrganisationMembers).not.toHaveBeenCalled()
  })

  it("admins see the members and add one, as member unless they choose administrator", async () => {
    vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
    vi.mocked(addOrganisationMember).mockResolvedValue({ data: MEMBERS[1] } as never)
    show({ role: "admin" })
    expect(await screen.findByRole("heading", { name: "Members" })).toBeInTheDocument()
    const row = await screen.findByRole("row", { name: /Max Muster/ })
    expect(within(row).getByRole("combobox", { name: "Role of Max Muster" })).toHaveTextContent("Member")
    fireEvent.click(screen.getByRole("button", { name: "Add member" }))
    fireEvent.change(screen.getByLabelText("ORCID iD"), { target: { value: "0000-0003-1415-9269" } })
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveTextContent("Member")
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    await waitFor(() => expect(addOrganisationMember).toHaveBeenCalled())
    expect(vi.mocked(addOrganisationMember).mock.calls[0][0]).toMatchObject({
      path: { segment: "leiza" },
      body: { orcid: "0000-0003-1415-9269", role: "member" },
    })
  })

  it("admins remove a member after an organisation-worded confirmation; the last-admin error is shown", async () => {
    vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
    vi.mocked(removeOrganisationMember).mockRejectedValue({ detail: "An organisation must keep at least one admin." })
    show({ role: "admin" })
    const row = await screen.findByRole("row", { name: /Jane Doe/ })
    fireEvent.click(within(row).getByRole("button", { name: "Remove" }))
    expect(screen.getByText("Leave this organisation?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Remove" }))
    expect(await screen.findByText("An organisation must keep at least one admin.")).toBeInTheDocument()
    expect(vi.mocked(removeOrganisationMember).mock.calls[0][0]).toMatchObject({
      path: { segment: "leiza", orcid: ME },
    })
  })

  it.each(["member", "admin"] as const)(
    "a %s starts a project that belongs to the organisation (WP-204)",
    async (role) => {
      vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
      show({ role })
      fireEvent.click(await screen.findByRole("button", { name: "New project" }))
      const choice = await screen.findByRole("combobox", { name: "Belongs to" })
      await waitFor(() => expect(choice).toHaveTextContent("Leibniz Centre for Archaeology"))
    }
  )
})
