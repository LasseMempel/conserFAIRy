import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, listSources, profileProperties, updateProfile } from "@/api/app/sdk.gen"
import type { ProfileOut, PropertyCandidateOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { useSession } from "@/hooks/use-session"
import type { ClassForm } from "@/lib/class-forms"
import { oneForm, projectFixture, savedFields as fieldsOf, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const KUR = "https://www.w3id.org/conservation/terms/ontology/"
const XSD = "http://www.w3.org/2001/XMLSchema#"
const TECHNICAL = /http|crm:|kur:|\bE\d+|P\d+_/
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
    definition: { en: "How many pieces" },
  }),
  candidate("contact", {
    kind: "object",
    ranges: [{ uri: CRM + "E21_Person", label: { en: "Person" }, term: false }],
    value_kind: null,
    datatype: null,
    definition: { en: "Who to ask about the object" },
  }),
]
const CRM_SOURCE = { project: "cidoc-crm", version: "7.1.3", title: { en: "CIDOC CRM" }, own: false }
const MORE = [
  candidate("note", { uri: CRM + "P3_has_note", label: { en: "Note" }, inherited: true, source: CRM_SOURCE }),
  candidate("consists", {
    uri: CRM + "P45_consists_of",
    label: { en: "consists of" },
    kind: "object",
    ranges: [{ uri: CRM + "E57_Material", label: { en: "Material" }, term: true }],
    value_kind: null,
    datatype: null,
    inherited: true,
    source: CRM_SOURCE,
  }),
]
const REVERSE = [
  candidate("produced", {
    uri: CRM + "P108_has_produced",
    label: { en: "has produced" },
    kind: "object",
    ranges: [{ uri: CRM + "E12_Production", label: { en: "Production" }, term: false }],
    value_kind: null,
    datatype: null,
    reverse: true,
    inverse: CRM + "P108i_was_produced_by",
    reverse_label: { en: "was produced by" },
    source: CRM_SOURCE,
  }),
]
const answer = (forward: PropertyCandidateOut[], reverse: PropertyCandidateOut[] = REVERSE) =>
  vi
    .mocked(profileProperties)
    .mockImplementation(async ({ query }) => ({ data: query.reverse ? reverse : forward }) as never)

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
  answer([...OWN, ...MORE])
  vi.mocked(updateProfile).mockImplementation(
    async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 4 } }) as never
  )
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
})

describe("AddFieldDialog", () => {
  it("groups the fitting fields by data model, the built-on ones and reverse relations collapsed, and searches all", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    expect(await within(dialog).findByText("Who to ask about the object")).toBeInTheDocument()
    expect(vi.mocked(profileProperties).mock.calls.map((c) => c[0].query)).toEqual(
      expect.arrayContaining([
        { class: KUR + "Objekt", inherited: true, reverse: false },
        { class: KUR + "Objekt", inherited: true, reverse: true },
      ])
    )
    expect(within(dialog).getByRole("heading", { name: "From your data model" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: /^Title\s*Already used here/ })).toBeDisabled()
    const more = within(dialog).getByRole("button", { name: "More properties" })
    expect(more).toHaveAttribute("aria-expanded", "false")
    expect(within(dialog).queryByText("Note")).toBeNull()
    expect(within(dialog).queryByText("was produced by")).toBeNull()
    fireEvent.click(more)
    expect(within(dialog).getByRole("list", { name: "More properties" })).toHaveTextContent("consists of")
    expect(within(dialog).getByText("Own fields of your data model fit better.")).toBeInTheDocument()
    fireEvent.click(more)
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "Search" }), { target: { value: "o" } })
    expect(within(dialog).getByText("Note")).toBeInTheDocument() // a search looks into the collapsed groups
    expect(within(dialog).getByText("was produced by")).toBeInTheDocument()
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "Search" }), { target: { value: "ask" } })
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((li) => li.textContent)
    ).toEqual(["ContactWho to ask about the object"])
  })

  it("puts every built-on model into one closed group sorted by label, naming the model only in technical details", async () => {
    const SCI = { project: "crmsci", version: "3.2", title: { en: "CRMsci" }, own: false }
    answer([
      ...OWN,
      ...MORE,
      candidate("sampled", { uri: "https://example.org/sci/O5", label: { en: "Sampled" }, source: SCI }),
    ])
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    await within(dialog).findByText("Contact")
    expect(within(dialog).queryByRole("button", { name: /More from|CIDOC CRM|CRMsci/ })).toBeNull()
    const more = within(dialog).getByRole("button", { name: "More properties" })
    expect(more).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(more)
    const list = within(dialog).getByRole("list", { name: "More properties" })
    const names = within(list)
      .getAllByRole("button", { name: /^(?!Technical details)/ })
      .map((b) => b.textContent)
    expect(names).toEqual(["consists of", "Note", "Sampled"])
    expect(list.textContent).not.toMatch(/CIDOC CRM|CRMsci/)
    const rows = within(list).getAllByRole("listitem")
    fireEvent.click(within(rows[2]).getByRole("button", { name: "Technical details" }))
    expect(rows[2]).toHaveTextContent("Data modelCRMsci 3.2")
    const own = within(dialog).getByRole("list", { name: "From your data model" })
    expect(within(own).queryByRole("button", { name: "Technical details" })).toBeNull()
  })

  it("shows no web addresses or data model codes (tier 1)", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    await within(dialog).findByText("Contact")
    fireEvent.click(within(dialog).getByRole("button", { name: "More properties" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Reverse relations" }))
    await within(dialog).findByText("Note")
    expect(dialog.textContent).not.toMatch(TECHNICAL)
    fireEvent.click(within(dialog).getByRole("button", { name: /^Contact/ }))
    await within(dialog).findByRole("radio", { name: /As a part/ })
    expect(dialog.textContent).not.toMatch(TECHNICAL)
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
          data: query.reverse
            ? []
            : query.class === CRM + "E21_Person"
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

  it("a relation with several value classes asks which; the term class opens the vocabulary choice", async () => {
    const documents = candidate("documents", {
      kind: "object",
      label: { en: "Documents" },
      ranges: [
        { uri: CRM + "E21_Person", label: { en: "Person" }, term: false },
        { uri: KUR + "Zustand", label: { en: "Condition" }, term: true },
      ],
      value_kind: null,
      datatype: null,
    })
    answer([documents])
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    fireEvent.click(await within(dialog).findByRole("button", { name: /^Documents/ }))
    expect(within(dialog).getByRole("radio", { name: /A part about “Person”/ })).toBeChecked()
    fireEvent.click(within(dialog).getByRole("radio", { name: /A term of the kind “Condition”/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }))
    const panel = await screen.findByRole("dialog", { name: "Field settings" })
    expect(within(panel).getByRole("group", { name: "Terms" })).toBeInTheDocument()
    fireEvent.keyDown(panel, { key: "Escape" })
    expect((await savedFields()).at(-1)).toMatchObject({
      path: [{ property: KUR + "documents" }],
      value_kind: "concept",
    })
  })

  it("a relation whose only value class is a term class becomes a term field at once", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    await within(dialog).findByText("Contact")
    fireEvent.click(within(dialog).getByRole("button", { name: "More properties" }))
    fireEvent.click(within(dialog).getByRole("button", { name: /^consists of/ }))
    const panel = await screen.findByRole("dialog", { name: "Field settings" })
    expect(within(panel).getByRole("group", { name: "Terms" })).toBeInTheDocument()
    fireEvent.keyDown(panel, { key: "Escape" })
    expect((await savedFields()).at(-1)).toMatchObject({
      path: [{ property: CRM + "P45_consists_of" }],
      label: { en: "consists of" },
      value_kind: "concept",
    })
  })

  it("a reverse relation is an inverse step named by its reverse name, kept after saving and reloading", async () => {
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    await within(dialog).findByText("Contact")
    fireEvent.click(within(dialog).getByRole("button", { name: "Reverse relations" }))
    fireEvent.click(within(dialog).getByRole("button", { name: /^was produced by/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" })) // as a section, the default
    const saved = (await savedFields()).at(-1)
    expect(saved).toMatchObject({
      path: [{ property: CRM + "P108_has_produced", inverse: true, class: CRM + "E12_Production" }],
      label: { en: "was produced by" },
      target_class: CRM + "E12_Production",
    })
    const reloaded = { ...structuredClone(PROFILE), ...oneForm(KUR + "Objekt", { groups: [], fields: [saved!] }) }
    vi.mocked(getProfile).mockResolvedValue({ data: reloaded } as never)
    renderWithProviders(<ProfileDesigner project={editor()} />)
    expect(await screen.findAllByRole("button", { name: "Edit field: was produced by" })).not.toHaveLength(0)
    const again = await openDialog()
    fireEvent.click(await within(again).findByRole("button", { name: "Reverse relations" }))
    expect(within(again).getByRole("button", { name: /^was produced by\s*Already used here/ })).toBeInTheDocument()
  })

  it("a reverse relation to a class with a page reads its records back and adds the forward field there (WP-227)", async () => {
    const production = { class: CRM + "E12_Production", fields: [], groups: [], vocabulary_defaults: [] }
    const withPage = { ...structuredClone(PROFILE), class_forms: [...PROFILE.class_forms, production] }
    vi.mocked(getProfile).mockResolvedValue({ data: withPage } as never)
    renderWithProviders(<ProfileDesigner project={editor()} />)
    const dialog = await openDialog()
    await within(dialog).findByText("Contact")
    fireEvent.click(within(dialog).getByRole("button", { name: "Reverse relations" }))
    fireEvent.click(within(dialog).getByRole("button", { name: /^was produced by/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalled())
    const [object, page] = vi.mocked(updateProfile).mock.calls[0][0].body.class_forms as ClassForm[]
    expect(object.fields.at(-1)).toMatchObject({
      path: [{ property: CRM + "P108_has_produced", inverse: true, class: CRM + "E12_Production" }],
      target_class: CRM + "E12_Production",
    })
    expect(page.fields).toEqual([
      expect.objectContaining({
        path: [{ property: CRM + "P108_has_produced" }],
        value_kind: "entity",
        target_class: KUR + "Objekt",
      }),
    ])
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
