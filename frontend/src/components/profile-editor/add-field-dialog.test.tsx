import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, listSources, profileProperties, updateProfile } from "@/api/app/sdk.gen"
import type { ProfileOut, PropertyCandidateOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { useSession } from "@/hooks/use-session"
import { oneForm, projectFixture, savedFields as fieldsOf, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const KUR = "https://www.w3id.org/conservation/terms/ontology/"
const XSD = "http://www.w3.org/2001/XMLSchema#"
const GROUP = "https://www.w3id.org/conservation/terms/shapes/GroupA"
const PROFILE: ProfileOut = {
  revision: 3,
  widgets: { text: ["text", "textarea"], number: ["number"], entity: ["details"], concept: ["picker"] },
  ontology: { project: "kur", version: "0.1" },
  ...oneForm(KUR + "Objekt", {
    groups: [{ id: GROUP, label: { de: "Objekt", en: "Object" }, order: 1 }],
    fields: [
      {
        path: [{ property: KUR + "titel" }],
        label: { en: "Title" },
        obligation: "optional",
        value_kind: "text",
        datatype: XSD + "string",
        widget: "text",
        order: 10,
        group: GROUP,
      },
    ],
  }),
}
const candidate = (name: string, extra: Partial<PropertyCandidateOut> = {}): PropertyCandidateOut => ({
  uri: KUR + name,
  label: { en: name[0].toUpperCase() + name.slice(1) },
  definition: {},
  kind: "datatype",
  ranges: [],
  source: { project: "kur", version: "1", title: {}, own: true },
  role: null,
  reverse: false,
  inverse: null,
  reverse_label: {},
  inherited: false,
  value_kind: "text",
  datatype: XSD + "string",
  ...extra,
})
const OWN = [
  candidate("titel", { label: { en: "Title" } }),
  candidate("count", {
    value_kind: "number",
    datatype: XSD + "integer",
    definition: { en: "How many pieces (P57 E60)" },
  }),
  candidate("contact", {
    kind: "object",
    ranges: [{ uri: CRM + "E21_Person", label: { en: "Person" }, term: false }],
    value_kind: null,
    datatype: null,
    definition: { en: "Who to ask about the object" },
  }),
]
const MORE = [candidate("note", { uri: CRM + "P3_has_note", label: { en: "Note" }, inherited: true })]

const editor = () => projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "editor" })
const openDialog = async (section = "Object") => {
  fireEvent.click(await screen.findByRole("button", { name: `Add field to “${section}”` }))
  return screen.findByRole("dialog", { name: "Add a field" })
}
const savedFields = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(updateProfile).toHaveBeenCalled())
  return fieldsOf(vi.mocked(updateProfile).mock.calls[0][0].body)
}

beforeEach(() => {
  vi.mocked(getProfile).mockResolvedValue({ data: structuredClone(PROFILE) } as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(profileProperties).mockImplementation(
    async ({ query }) => ({ data: query.inherited ? [...OWN, ...MORE] : OWN }) as never
  )
  vi.mocked(updateProfile).mockImplementation(
    async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 4 } }) as never
  )
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
})

describe("AddFieldDialog", () => {
  it("lists the fitting fields in plain words, marks used ones, searches and shows more general ones on request", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    expect(await within(dialog).findByText("Who to ask about the object")).toBeInTheDocument()
    expect(vi.mocked(profileProperties).mock.calls[0][0].query).toEqual({ class: KUR + "Objekt", inherited: false })
    expect(within(dialog).getByRole("button", { name: /^Title\s*Already in this section/ })).toBeDisabled()
    expect(within(dialog).queryByText("Note")).toBeNull()
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Also show fields of more general kinds" }))
    expect(await within(dialog).findByText("Note")).toBeInTheDocument()
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "Search" }), { target: { value: "ask" } })
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((li) => li.textContent)
    ).toEqual(["ContactWho to ask about the object"])
  })

  it("shows no web addresses or data model codes (tier 1)", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    await within(dialog).findByText("Contact")
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Also show fields of more general kinds" }))
    await within(dialog).findByText("Note")
    fireEvent.click(within(dialog).getByRole("button", { name: /^Contact/ }))
    await within(dialog).findByRole("radio", { name: /As a section/ })
    expect(dialog.textContent).not.toMatch(/http|crm:|kur:|\bE\d+|P\d+_/)
  })

  it("adds a value field at the end of the section and saves it", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    fireEvent.click(await within(dialog).findByRole("button", { name: /^Count/ }))
    expect(await screen.findByRole("button", { name: "Edit field: Count" })).toBeInTheDocument()
    expect((await savedFields()).at(-1)).toMatchObject({
      path: [{ property: KUR + "count" }],
      value_kind: "number",
      widget: "number",
      datatype: XSD + "integer",
      group: GROUP,
      obligation: "optional",
    })
  })

  it("a relation becomes a section with its own Add field", async () => {
    vi.mocked(profileProperties).mockImplementation(
      async ({ query }) =>
        ({
          data:
            query.class === CRM + "E21_Person"
              ? [candidate("name", { uri: CRM + "P1_is_identified_by", label: { en: "Name" } })]
              : OWN,
        }) as never
    )
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    fireEvent.click(await within(dialog).findByRole("button", { name: /^Contact/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }))
    const inner = await openDialog("Contact")
    fireEvent.click(await within(inner).findByRole("button", { name: /^Name/ }))
    expect(await screen.findByRole("button", { name: "Edit field: Name" })).toBeInTheDocument()
    const fields = await savedFields()
    const section = [{ property: KUR + "contact", class: CRM + "E21_Person" }]
    expect(fields.slice(-2)).toMatchObject([
      {
        path: section,
        value_kind: "entity",
        nesting: "inline",
        target_class: CRM + "E21_Person",
        widget: "details",
        group: GROUP,
      },
      { path: [...section, { property: CRM + "P1_is_identified_by" }], value_kind: "text" },
    ])
    expect(fields.at(-1)).not.toHaveProperty("group")
  })

  it("a relation as a vocabulary term opens the field settings to choose the vocabulary", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    fireEvent.click(await within(dialog).findByRole("button", { name: /^Contact/ }))
    fireEvent.click(within(dialog).getByRole("radio", { name: /As a term from a vocabulary/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }))
    const panel = await screen.findByRole("dialog", { name: "Field settings" })
    expect(within(panel).getByRole("group", { name: "Terms" })).toBeInTheDocument() // the binding editor
    fireEvent.keyDown(panel, { key: "Escape" })
    expect((await savedFields()).at(-1)).toMatchObject({
      path: [{ property: KUR + "contact" }],
      value_kind: "concept",
      widget: "picker",
    })
  })

  it("is not offered to readers", async () => {
    renderWithProviders(
      <ProfileDesigner
        project={projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "viewer" })}
      />
    )
    await screen.findByRole("button", { name: "Edit field: Title" })
    expect(screen.queryByRole("button", { name: /Add field/ })).toBeNull()
  })
})
