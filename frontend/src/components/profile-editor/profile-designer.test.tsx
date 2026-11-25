import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { focusManager } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createRelease, deriveProfile, getProfile, listReleases, listSources, updateProfile } from "@/api/app/sdk.gen"
import type { ProfileOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { ReleaseList } from "@/components/project/release-list"
import { MakeCopyDialog } from "@/components/project/make-copy-dialog"
import { useSession } from "@/hooks/use-session"
import { FormsDraft } from "@/lib/forms-draft"
import { oneForm, projectFixture, savedFields, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const KUR = "https://www.w3id.org/conservation/terms/ontology/"
const GROUP = "https://www.w3id.org/conservation/terms/shapes/GroupA"
const PROFILE: ProfileOut = {
  revision: 7,
  widgets: {
    text: ["text", "textarea", "select", "checkbox"],
    date: ["date", "select"],
    entity: ["details"],
    concept: ["picker", "select"],
  },
  ontology: { project: "kur", version: "0.1" },
  ...oneForm(KUR + "Dokumentation", {
    groups: [{ id: GROUP, label: { de: "Verwaltung", en: "Administration" }, order: 1 }],
    fields: [
      {
        path: [{ property: KUR + "titel" }],
        label: { de: "Titel", en: "Title" },
        obligation: "optional",
        value_kind: "text",
        datatype: "http://www.w3.org/2001/XMLSchema#string",
        widget: "text",
        order: 10,
        group: GROUP,
      },
      {
        path: [{ property: CRM + "P70_documents", class: KUR + "Eingriff" }],
        label: { de: "Eingriff", en: "Intervention" },
        obligation: "mandatory",
        value_kind: "entity",
        nesting: "inline",
        target_class: KUR + "Eingriff",
        widget: "details",
        order: 20,
        group: GROUP,
      },
      {
        path: [{ property: CRM + "P70_documents", class: KUR + "Eingriff" }, { property: CRM + "P4_has_time-span" }],
        label: { de: "Datum", en: "Date" },
        obligation: "recommended",
        value_kind: "date",
        datatype: "http://www.w3.org/2001/XMLSchema#date",
        widget: "date",
        order: 30,
      },
    ],
  }),
}
const FORM = FormsDraft.of(PROFILE).forms[0]
const profileProject = (patch = {}) =>
  projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "editor", ...patch })

beforeEach(() => {
  vi.mocked(getProfile).mockResolvedValue({ data: structuredClone(PROFILE) } as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
})

describe("ProfileDesigner", () => {
  it("shows the form in plain language: sections, cards, no web addresses or CRM terms", async () => {
    const { container } = renderWithProviders(<ProfileDesigner project={profileProject()} />)
    expect(await screen.findByRole("heading", { name: "Administration" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Edit field: Title" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Show fields in this part" }))
    expect(screen.getByRole("button", { name: "Edit field: Date" })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/http|crm:|P70|E52/)
  })

  describe("a colleague saved meanwhile (WP-074, ADR-0024 A2)", () => {
    const renamed = {
      ...PROFILE,
      revision: 8,
      ...oneForm(FORM.class, {
        groups: FORM.groups,
        fields: [{ ...FORM.fields[0], label: { de: "Titel", en: "Headline" } }, ...FORM.fields.slice(1)],
      }),
    }
    const refetch = async () => {
      vi.mocked(getProfile).mockResolvedValue({ data: structuredClone(renamed) } as never)
      await act(async () => {
        focusManager.setFocused(false)
        focusManager.setFocused(true)
      })
      await waitFor(() => expect(getProfile).toHaveBeenCalledTimes(2))
    }
    const makeRequired = async (name: string) => {
      fireEvent.click(await screen.findByRole("button", { name }))
      const panel = await screen.findByRole("dialog", { name: "Field settings" })
      fireEvent.click(within(panel).getByRole("radio", { name: /^Required\s*Must be filled in\./ }))
      fireEvent.keyDown(panel, { key: "Escape" })
    }
    const savedBody = async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }))
      await waitFor(() => expect(updateProfile).toHaveBeenCalled())
      return vi.mocked(updateProfile).mock.calls[0][0].body
    }

    it("replaces an unchanged copy with the newer version and says so", async () => {
      vi.mocked(updateProfile).mockImplementation(
        async ({ body }) => ({ data: { ...renamed, ...body, revision: 9 } }) as never
      )
      renderWithProviders(<ProfileDesigner project={profileProject()} />)
      await screen.findByRole("button", { name: "Edit field: Title" })
      await refetch()
      expect(await screen.findByRole("status")).toHaveTextContent(
        "Someone else saved this form. You now see the newest version."
      )
      await makeRequired("Edit field: Headline")
      const body = await savedBody()
      expect(body.revision).toBe(8)
      expect(savedFields(body)[0].label).toEqual({ de: "Titel", en: "Headline" })
    })

    it("keeps a changed copy with its old revision, so the save meets the conflict dialog", async () => {
      vi.mocked(updateProfile).mockRejectedValue({
        detail: "This profile was changed by someone else.",
        current: renamed,
      })
      renderWithProviders(<ProfileDesigner project={profileProject()} />)
      await makeRequired("Edit field: Title")
      await refetch()
      expect(screen.getByRole("button", { name: "Edit field: Title" })).toBeInTheDocument()
      expect((await savedBody()).revision).toBe(7)
      expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
    })
  })

  it("edits a field and saves with the revision it is based on", async () => {
    vi.mocked(updateProfile).mockImplementation(
      async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 8 } }) as never
    )
    renderWithProviders(<ProfileDesigner project={profileProject()} />)
    fireEvent.click(await screen.findByRole("button", { name: "Edit field: Title" }))
    const panel = await screen.findByRole("dialog", { name: "Field settings" })
    fireEvent.click(within(panel).getByRole("radio", { name: /^Required\s*Must be filled in\./ }))
    expect(within(panel).queryByText(/http/)).toBeNull()
    fireEvent.keyDown(panel, { key: "Escape" })
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes")
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalled())
    const body = vi.mocked(updateProfile).mock.calls[0][0].body
    expect(body.revision).toBe(7)
    expect(savedFields(body)[0]).toMatchObject({ obligation: "mandatory" })
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.")
  })

  it("offers only input types that fit the field", async () => {
    renderWithProviders(<ProfileDesigner project={profileProject()} />)
    fireEvent.click(await screen.findByRole("button", { name: "Show fields in this part" }))
    fireEvent.click(screen.getByRole("button", { name: "Edit field: Date" }))
    const panel = await screen.findByRole("dialog", { name: "Field settings" })
    expect(within(panel).getByRole("combobox", { name: "Input type" })).toBeDisabled() // a date offers only "Date" without values
  })

  it("moves and removes fields; a removed section takes its fields along", async () => {
    vi.mocked(updateProfile).mockImplementation(
      async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 8 } }) as never
    )
    renderWithProviders(<ProfileDesigner project={profileProject()} />)
    fireEvent.click(await screen.findByRole("button", { name: "Move up: Intervention" }))
    fireEvent.click(screen.getByRole("button", { name: "Remove field: Title" }))
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalled())
    expect(
      savedFields(vi.mocked(updateProfile).mock.calls[0][0].body).map((f) => (f.label as { en: string }).en)
    ).toEqual(["Intervention", "Date"])
  })

  it("a stale save opens the conflict dialog; reload takes over the current profile", async () => {
    const current = {
      ...PROFILE,
      revision: 9,
      ...oneForm(FORM.class, { groups: FORM.groups, fields: FORM.fields.slice(0, 1) }),
    }
    vi.mocked(updateProfile).mockRejectedValue({ detail: "This profile was changed by someone else.", current })
    renderWithProviders(<ProfileDesigner project={profileProject()} />)
    fireEvent.click(await screen.findByRole("button", { name: "Move up: Intervention" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    fireEvent.click(await screen.findByRole("button", { name: "Reload" }))
    await waitFor(() => expect(screen.queryByRole("button", { name: "Edit field: Intervention" })).toBeNull())
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("frozen profiles and readers get no edit controls", async () => {
    renderWithProviders(<ProfileDesigner project={profileProject({ origin: "frozen", role: "owner" })} />)
    expect(await screen.findByText(/This form is fixed/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Make my own copy" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
    expect(screen.queryByRole("button", { name: /Move up/ })).toBeNull()
  })

  it("contributors see the form read-only", async () => {
    renderWithProviders(<ProfileDesigner project={profileProject({ role: "contributor" })} />)
    expect(await screen.findByText("You can look at this form but not change it.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
  })
})

describe("Publish version and make a copy", () => {
  it("publishes a version from the releases tab", async () => {
    vi.mocked(listReleases).mockResolvedValue({ data: [] } as never)
    vi.mocked(createRelease).mockResolvedValue({ data: { version: "0.4" } } as never)
    renderWithProviders(<ReleaseList slug="prof" kind="profile" canPublish />)
    fireEvent.click(screen.getByRole("button", { name: "Publish version" }))
    fireEvent.change(await screen.findByLabelText("Version"), { target: { value: "0.4" } })
    fireEvent.click(screen.getByRole("button", { name: "Publish" }))
    await waitFor(() =>
      expect(createRelease).toHaveBeenCalledWith(
        expect.objectContaining({ path: { slug: "prof" }, body: { version: "0.4" } })
      )
    )
  })

  it("downloads the form and each published version as linked data (WP-047)", async () => {
    renderWithProviders(<ProfileDesigner project={profileProject()} />)
    fireEvent.pointerDown(await screen.findByRole("button", { name: "Download" }), { button: 0, ctrlKey: false })
    for (const [name, format] of [
      ["as linked data (Turtle)", "ttl"],
      ["as linked data (JSON-LD)", "jsonld"],
    ]) {
      expect(await screen.findByRole("menuitem", { name })).toHaveAttribute(
        "href",
        `/api/projects/prof/rdf?format=${format}`
      )
    }
    expect(screen.getAllByRole("menuitem")).toHaveLength(2)
  })

  it("offers the shapes of a published version in its download menu", async () => {
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "0.3", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    renderWithProviders(<ReleaseList slug="prof" kind="profile" />)
    fireEvent.pointerDown(await screen.findByRole("button", { name: "Download" }), { button: 0, ctrlKey: false })
    expect(await screen.findByRole("menuitem", { name: "as linked data (JSON-LD)" })).toHaveAttribute(
      "href",
      "/api/projects/prof/releases/0.3/rdf?format=jsonld"
    )
    expect(screen.getByRole("menuitem", { name: "as JSON" })).toBeInTheDocument()
  })

  it("makes a copy of a published version and opens it", async () => {
    vi.mocked(listReleases).mockResolvedValue({
      data: [{ version: "0.3", created_at: "2026-11-10T10:00:00Z", created_by: null }],
    } as never)
    vi.mocked(deriveProfile).mockResolvedValue({ data: { slug: "my-kur" } } as never)
    const { router } = renderWithProviders(<MakeCopyDialog project={profileProject({ origin: "frozen" })} />)
    fireEvent.click(screen.getByRole("button", { name: "Make my own copy" }))
    fireEvent.pointerDown(await screen.findByRole("combobox", { name: "Version to copy" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: "0.3" }))
    fireEvent.change(screen.getByLabelText("Short name"), { target: { value: "my-kur" } })
    fireEvent.click(screen.getByRole("button", { name: "Make copy" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/p/my-kur/form"))
    expect(vi.mocked(deriveProfile).mock.calls[0][0].body).toEqual({ version: "0.3", slug: "my-kur", title: {} })
  })

  it("is not offered to anonymous visitors", () => {
    vi.mocked(useSession).mockReturnValue(sessionFixture(false) as never)
    renderWithProviders(<MakeCopyDialog project={profileProject()} />)
    expect(screen.queryByRole("button", { name: "Make my own copy" })).toBeNull()
  })
})
