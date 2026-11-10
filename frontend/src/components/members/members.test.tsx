import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { addMember, changeMemberRole, listMembers, removeMember } from "@/api/app/sdk.gen"
import type { MemberOut } from "@/api/app/types.gen"
import { ProjectMembers } from "@/components/members/project-members"
import { useSession } from "@/hooks/use-session"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ listMembers: vi.fn(), addMember: vi.fn(), changeMemberRole: vi.fn(), removeMember: vi.fn() }))
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const ME = "0000-0002-1825-0097" // sessionFixture's user
const OTHER = "0000-0001-5109-3700"
const MEMBERS: MemberOut[] = [
  { orcid: ME, display_name: "Jane Doe", role: "owner" },
  { orcid: OTHER, display_name: "Max Muster", role: "editor" },
]

function show(role: "owner" | "editor" = "owner", visibility: "private" | "public" = "private") {
  renderWithProviders(<ProjectMembers project={projectFixture({ role, visibility })} />)
}

function row(name: string) {
  return screen.getByRole("row", { name: new RegExp(name) })
}

beforeEach(() => {
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(listMembers).mockResolvedValue({ data: MEMBERS } as never)
})

describe("ProjectMembers", () => {
  it("lists members with ORCID links; non-owners get no controls", async () => {
    show("editor")
    expect(await screen.findByText("Max Muster")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: OTHER })).toHaveAttribute("href", `https://orcid.org/${OTHER}`)
    expect(within(row("Max Muster")).getByText("Editor")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add member" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull()
    expect(screen.queryByRole("combobox")).toBeNull()
  })

  it("owners add a member by ORCID iD, as viewer unless they choose more; an invalid format is rejected before sending", async () => {
    vi.mocked(addMember).mockResolvedValue({ data: { orcid: "0000-0003-1415-9269", display_name: "New", role: "editor" } } as never)
    show()
    fireEvent.click(await screen.findByRole("button", { name: "Add member" }))
    const input = screen.getByLabelText("ORCID iD")
    fireEvent.change(input, { target: { value: "1234" } })
    expect(screen.getByText("Format: 0000-0000-0000-0000 (last character may be X).")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled()
    fireEvent.change(input, { target: { value: "0000-0003-1415-926X" } })
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    await waitFor(() => expect(addMember).toHaveBeenCalled())
    expect(vi.mocked(addMember).mock.calls[0][0]).toMatchObject({ path: { slug: "kur" }, body: { orcid: "0000-0003-1415-926X", role: "viewer" } })
  })

  it("shows the API message when the person is unknown", async () => {
    vi.mocked(addMember).mockRejectedValue({ detail: "No user with this ORCID iD. The person must log in to conserFAIRy once." })
    show()
    fireEvent.click(await screen.findByRole("button", { name: "Add member" }))
    fireEvent.change(screen.getByLabelText("ORCID iD"), { target: { value: "0000-0003-1415-9269" } })
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(await screen.findByText(/The person must log in/)).toBeInTheDocument()
  })

  it("owners change a role; the last-owner error from the API is shown", async () => {
    vi.mocked(changeMemberRole).mockRejectedValue({ detail: "A project must keep at least one owner." })
    show()
    const trigger = await screen.findByRole("combobox", { name: "Role of Jane Doe" })
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" })
    fireEvent.click(await screen.findByRole("option", { name: "Viewer" }))
    await waitFor(() => expect(changeMemberRole).toHaveBeenCalled())
    expect(vi.mocked(changeMemberRole).mock.calls[0][0]).toMatchObject({ path: { slug: "kur", orcid: ME }, body: { role: "viewer" } })
    expect(await screen.findByText("A project must keep at least one owner.")).toBeInTheDocument()
  })

  it("removing another member asks for confirmation", async () => {
    vi.mocked(removeMember).mockResolvedValue({ data: undefined } as never)
    show()
    fireEvent.click(within(await screen.findByRole("row", { name: /Max Muster/ })).getByRole("button", { name: "Remove" }))
    expect(screen.getByText("Remove Max Muster from the project?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Remove" }))
    await waitFor(() => expect(removeMember).toHaveBeenCalled())
    expect(vi.mocked(removeMember).mock.calls[0][0]).toMatchObject({ path: { slug: "kur", orcid: OTHER } })
  })

  it("removing yourself warns that a private project becomes invisible", async () => {
    vi.mocked(removeMember).mockRejectedValue({ detail: "A project must keep at least one owner." })
    show()
    fireEvent.click(within(await screen.findByRole("row", { name: /Jane Doe/ })).getByRole("button", { name: "Remove" }))
    expect(screen.getByText("Leave this project?")).toBeInTheDocument()
    expect(screen.getByText(/A private project is no longer visible to you/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Remove" }))
    expect(await screen.findByText("A project must keep at least one owner.")).toBeInTheDocument()
  })
})
