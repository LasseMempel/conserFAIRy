import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { focusManager } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, listSources, profileProperties, releaseClasses, updateProfile } from "@/api/app/sdk.gen"
import type { ProfileOut, PropertyCandidateOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { useSession } from "@/hooks/use-session"
import type { ClassForm } from "@/lib/class-forms"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

/** WP-156: the designer lists, adds and switches class forms and sets a relation's mode; a linked list writes its back reference. */
const EX = "https://example.org/onto/"
const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const OBJ = EX + "Obj"
const INT = EX + "Intervention"
const P31 = CRM + "P31_has_modified"
const TECHNICAL = /https?:|crm:|\bP31\b|\bE\d+\b|SHACL/
const OBJECT: ClassForm = {
  class: OBJ,
  groups: [],
  vocabulary_defaults: [],
  fields: [
    {
      path: [{ property: EX + "name" }],
      label: { en: "Name" },
      obligation: "optional",
      value_kind: "text",
      widget: "text",
      order: 10,
    },
    {
      path: [{ property: P31, inverse: true, class: INT }],
      label: { en: "Interventions" },
      obligation: "optional",
      value_kind: "entity",
      nesting: "inline",
      target_class: INT,
      widget: "details",
      order: 20,
    },
  ],
}
const PROFILE: ProfileOut = {
  revision: 3,
  widgets: { text: ["text"], entity: ["details"] },
  ontology: { project: "kur", version: "1" },
  class_forms: [OBJECT],
}
const CLASSES = [
  { uri: OBJ, label: { en: "E22 Human-Made Object" }, definition: {} },
  { uri: INT, label: { en: "E11 Modification", de: "E11 Bearbeitung" }, definition: {} },
]
const XSD = "http://www.w3.org/2001/XMLSchema#"
const OWN_SOURCE = { project: "kur", version: "1", title: { en: "Conservation terms" }, own: true }
const CRM_SOURCE = { project: "cidoc-crm", version: "7.1.3", title: { en: "CIDOC CRM" }, own: false }
const candidate = (uri: string, label: string, extra: Partial<PropertyCandidateOut> = {}): PropertyCandidateOut => ({
  uri,
  label: { en: label },
  definition: {},
  kind: "datatype",
  ranges: [],
  value_kind: "date",
  datatype: XSD + "date",
  inherited: false,
  source: OWN_SOURCE,
  role: null,
  reverse: false,
  inverse: null,
  reverse_label: {},
  ...extra,
})
/** What a form part of the intervention class may hold: own fields (one through a more general class) and a CRM one. */
const INT_FIELDS = [
  candidate(EX + "date", "Date"),
  candidate(EX + "remark", "Remark", { value_kind: "text", datatype: XSD + "string", inherited: true }),
  candidate(CRM + "P45_consists_of", "consists of", {
    kind: "object",
    ranges: [{ uri: CRM + "E57_Material", label: { en: "Material" }, term: true }],
    value_kind: null,
    datatype: null,
    inherited: true,
    source: CRM_SOURCE,
  }),
]
const project = projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "editor" })
const formsOf = (body: { class_forms: unknown[] }) => body.class_forms as ClassForm[]

beforeEach(() => {
  vi.mocked(getProfile).mockResolvedValue({ data: structuredClone(PROFILE) } as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(releaseClasses).mockResolvedValue({ data: CLASSES } as never)
  vi.mocked(profileProperties).mockImplementation(
    async ({ query }) => ({ data: query.reverse || query.class !== INT ? [] : INT_FIELDS }) as never
  )
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(updateProfile).mockImplementation(
    async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 4 } }) as never
  )
})

const parts = () => screen.getByRole("navigation", { name: "Pages of the form" })
const savedBody = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(updateProfile).toHaveBeenCalled())
  return vi.mocked(updateProfile).mock.calls[0][0].body
}
const pickDialog = () => screen.findByRole("dialog", { name: "Fields of “Modification”" })
const skipPicking = async () => {
  fireEvent.keyDown(await pickDialog(), { key: "Escape" })
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Fields of “Modification”" })).toBeNull())
}
const openSettings = async (name: string) => {
  fireEvent.click(await screen.findByRole("button", { name: `Edit field: ${name}` }))
  return screen.findByRole("dialog", { name: "Field settings" })
}

describe("class forms in the designer", () => {
  it("opens on the first page in stored order and marks none as first (WP-172 D2)", async () => {
    const intervention: ClassForm = { class: INT, fields: [], groups: [], vocabulary_defaults: [] }
    vi.mocked(getProfile).mockResolvedValue({ data: { ...PROFILE, class_forms: [intervention, OBJECT] } } as never)
    renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("navigation", { name: "Pages of the form" })
    expect(await within(parts()).findByRole("button", { name: "Modification", pressed: true })).toBeInTheDocument()
    const tabs = within(parts())
      .getAllByRole("button")
      .filter((button) => button.hasAttribute("aria-pressed"))
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Modification", "Human-Made Object"])
  })

  it("lists the class forms by plain name in page order and adds one with its own fields ticked", async () => {
    const { container } = renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("navigation", { name: "Pages of the form" })
    expect(await within(parts()).findByRole("button", { name: /Human-Made Object/, pressed: true })).toBeInTheDocument()
    fireEvent.click(within(parts()).getByRole("button", { name: "Add a page" }))
    const dialog = await screen.findByRole("dialog", { name: "Add a page" })
    fireEvent.click(await within(dialog).findByRole("button", { name: /Modification/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    const pick = await pickDialog()
    expect(await within(pick).findByRole("checkbox", { name: "Date" })).toBeChecked()
    expect(within(pick).getByRole("checkbox", { name: "Remark" })).not.toBeChecked()
    const more = within(pick).getByRole("button", { name: "More properties" })
    expect(more).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(more)
    fireEvent.click(within(pick).getByRole("checkbox", { name: "consists of" }))
    expect(pick).not.toHaveTextContent(TECHNICAL)
    fireEvent.click(within(pick).getByRole("button", { name: "Add 2 fields" }))
    expect(within(parts()).getByRole("button", { name: "Modification", pressed: true })).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Edit field: Date" })).toBeInTheDocument()
    expect(container).not.toHaveTextContent(TECHNICAL)
    const forms = formsOf(await savedBody())
    expect(forms.map((f) => f.class)).toEqual([OBJ, INT])
    expect(forms[1]).not.toHaveProperty("word")
    expect(forms[1].fields).toEqual([
      expect.objectContaining({ path: [{ property: EX + "date" }], value_kind: "date", datatype: XSD + "date" }),
      expect.objectContaining({
        path: [{ property: CRM + "P45_consists_of" }],
        value_kind: "concept",
        target_class: CRM + "E57_Material",
      }),
    ])
    expect(vi.mocked(updateProfile).mock.calls[0][0].body).toEqual({ revision: 3, class_forms: forms })
  })

  it("a new form part may start without fields", async () => {
    renderWithProviders(<ProfileDesigner project={project} />)
    fireEvent.click(
      await within(await screen.findByRole("navigation", { name: "Pages of the form" })).findByRole("button", {
        name: "Add a page",
      })
    )
    const dialog = await screen.findByRole("dialog", { name: "Add a page" })
    fireEvent.click(await within(dialog).findByRole("button", { name: /Modification/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    const pick = await pickDialog()
    fireEvent.click(await within(pick).findByRole("checkbox", { name: "Date" }))
    fireEvent.click(within(pick).getByRole("button", { name: "Add 0 fields" }))
    expect(formsOf(await savedBody())[1]).toMatchObject({ class: INT, fields: [] })
  })

  it("“linked list” adds the target's form part with a field pointing back, saved together", async () => {
    renderWithProviders(<ProfileDesigner project={project} />)
    const panel = await openSettings("Interventions")
    fireEvent.click(within(panel).getByRole("radio", { name: /^Linked list/ }))
    const pick = await pickDialog() // the target's new form part asks for its fields
    fireEvent.click(await within(pick).findByRole("button", { name: "Add 1 field" }))
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Fields of “Modification”" })).toBeNull())
    expect(within(panel).getByText(/gets a field that points back here/)).toBeInTheDocument()
    expect(panel).not.toHaveTextContent(TECHNICAL)
    fireEvent.keyDown(panel, { key: "Escape" })
    const [object, child] = formsOf(await savedBody())
    expect(object.fields[1]).toMatchObject({ nesting: "list", repeat_at: 0 })
    expect(child).toMatchObject({ class: INT })
    expect(child.fields).toEqual([
      expect.objectContaining({
        path: [{ property: P31 }],
        label: { en: "Human-Made Object" },
        value_kind: "entity",
        nesting: "reference",
        target_class: OBJ,
      }),
      expect.objectContaining({ path: [{ property: EX + "date" }] }),
    ])
  })

  it("leaving the linked list removes the field pointing back; “pick existing” offers to add the form part", async () => {
    renderWithProviders(<ProfileDesigner project={project} />)
    const panel = await openSettings("Interventions")
    fireEvent.click(within(panel).getByRole("radio", { name: /^Linked list/ }))
    await skipPicking()
    fireEvent.click(within(panel).getByRole("radio", { name: /^Pick existing/ }))
    expect(within(panel).getByRole("button", { name: "Open the page “Modification”" })).toBeInTheDocument()
    fireEvent.keyDown(panel, { key: "Escape" })
    const [object, child] = formsOf(await savedBody())
    expect(object.fields[1].nesting).toBe("reference")
    expect(child.fields).toEqual([])
  })

  it("“pick existing” adds the target's form part with the picked fields", async () => {
    renderWithProviders(<ProfileDesigner project={project} />)
    const panel = await openSettings("Interventions")
    fireEvent.click(within(panel).getByRole("radio", { name: /^Pick existing/ }))
    expect(screen.queryByRole("dialog", { name: "Fields of “Modification”" })).toBeNull()
    fireEvent.click(within(panel).getByRole("button", { name: "Add a page for “Modification”" }))
    fireEvent.click(await within(await pickDialog()).findByRole("button", { name: "Add 1 field" }))
    expect(await within(panel).findByRole("button", { name: "Open the page “Modification”" })).toBeInTheDocument()
    fireEvent.keyDown(panel, { key: "Escape" })
    const [, child] = formsOf(await savedBody())
    expect(child.fields).toEqual([expect.objectContaining({ path: [{ property: EX + "date" }] })])
  })

  it("a refetch while editing keeps the open class form", async () => {
    const both = {
      ...structuredClone(PROFILE),
      class_forms: [OBJECT, { ...OBJECT, class: INT, fields: [] }],
    }
    vi.mocked(getProfile).mockResolvedValue({ data: both } as never)
    renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("navigation", { name: "Pages of the form" })
    fireEvent.click(await within(parts()).findByRole("button", { name: "Modification" }))
    vi.mocked(getProfile).mockResolvedValue({ data: { ...structuredClone(both), revision: 4 } } as never)
    await act(async () => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(getProfile).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole("status")).toHaveTextContent("You now see the newest version")
    expect(within(parts()).getByRole("button", { name: "Modification", pressed: true })).toBeInTheDocument()
  })

  it("shows a refused save in plain words", async () => {
    vi.mocked(updateProfile).mockRejectedValue({
      detail: "https://example.org/onto/Intervention has no back reference for its linked list",
      code: "profile.list_back_reference_missing",
      params: { class: INT },
    })
    renderWithProviders(<ProfileDesigner project={project} />)
    const panel = await openSettings("Interventions")
    fireEvent.click(within(panel).getByRole("radio", { name: /^Linked list/ }))
    await skipPicking()
    fireEvent.keyDown(panel, { key: "Escape" })
    await savedBody()
    expect(await screen.findByText(/needs a field on the linked records' page that points back/)).toBeInTheDocument()
  })
})
