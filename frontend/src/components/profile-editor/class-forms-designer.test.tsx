import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { focusManager } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, listSources, releaseClasses, updateProfile } from "@/api/app/sdk.gen"
import type { ProfileOut } from "@/api/app/types.gen"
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
  word: "object",
  identifier_field: null,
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
  default_class: OBJ,
}
const CLASSES = [
  { uri: OBJ, label: { en: "E22 Human-Made Object" }, definition: {} },
  { uri: INT, label: { en: "E11 Modification", de: "E11 Bearbeitung" }, definition: {} },
]
const project = projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "editor" })
const formsOf = (body: { class_forms: unknown[] }) => body.class_forms as ClassForm[]

beforeEach(() => {
  vi.mocked(getProfile).mockResolvedValue({ data: structuredClone(PROFILE) } as never)
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(releaseClasses).mockResolvedValue({ data: CLASSES } as never)
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(updateProfile).mockImplementation(
    async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 4 } }) as never
  )
})

const parts = () => screen.getByRole("navigation", { name: "Parts of the form" })
const savedBody = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(updateProfile).toHaveBeenCalled())
  return vi.mocked(updateProfile).mock.calls[0][0].body
}
const openSettings = async (name: string) => {
  fireEvent.click(await screen.findByRole("button", { name: `Edit field: ${name}` }))
  return screen.findByRole("dialog", { name: "Field settings" })
}

describe("class forms in the designer", () => {
  it("lists the class forms by plain name, default first, and adds one for a class of the data model", async () => {
    const { container } = renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("navigation", { name: "Parts of the form" })
    expect(await within(parts()).findByRole("button", { name: /Human-Made Object/, pressed: true })).toBeInTheDocument()
    fireEvent.click(within(parts()).getByRole("button", { name: "Add a form part" }))
    const dialog = await screen.findByRole("dialog", { name: "Add a form part" })
    fireEvent.click(await within(dialog).findByRole("button", { name: /Modification/ }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }))
    expect(within(parts()).getByRole("button", { name: "Modification", pressed: true })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit field: Name" })).toBeNull() // the new part starts empty
    expect(container).not.toHaveTextContent(TECHNICAL)
    const forms = formsOf(await savedBody())
    expect(forms.map((f) => [f.class, f.word, f.fields.length])).toEqual([
      [OBJ, "object", 2],
      [INT, "modification", 0],
    ])
    expect(vi.mocked(updateProfile).mock.calls[0][0].body).toMatchObject({ revision: 3, default_class: OBJ })
  })

  it("“linked list” adds the target's form part with a field pointing back, saved together", async () => {
    renderWithProviders(<ProfileDesigner project={project} />)
    const panel = await openSettings("Interventions")
    fireEvent.click(within(panel).getByRole("radio", { name: /^Linked list/ }))
    expect(within(panel).getByText(/gets a field that points back here/)).toBeInTheDocument()
    expect(panel).not.toHaveTextContent(TECHNICAL)
    fireEvent.keyDown(panel, { key: "Escape" })
    const [object, child] = formsOf(await savedBody())
    expect(object.fields[1]).toMatchObject({ nesting: "list", repeat_at: 0 })
    expect(child).toMatchObject({ class: INT, word: "modification" })
    expect(child.fields).toEqual([
      expect.objectContaining({
        path: [{ property: P31 }],
        label: { en: "Human-Made Object" },
        value_kind: "entity",
        nesting: "reference",
        target_class: OBJ,
      }),
    ])
  })

  it("leaving the linked list removes the field pointing back; “pick existing” offers to add the form part", async () => {
    renderWithProviders(<ProfileDesigner project={project} />)
    const panel = await openSettings("Interventions")
    fireEvent.click(within(panel).getByRole("radio", { name: /^Linked list/ }))
    fireEvent.click(within(panel).getByRole("radio", { name: /^Pick existing/ }))
    expect(within(panel).getByRole("button", { name: "Open the form part “Modification”" })).toBeInTheDocument()
    fireEvent.keyDown(panel, { key: "Escape" })
    const [object, child] = formsOf(await savedBody())
    expect(object.fields[1].nesting).toBe("reference")
    expect(child.fields).toEqual([])
  })

  it("a refetch while editing keeps the open class form", async () => {
    const both = {
      ...structuredClone(PROFILE),
      class_forms: [OBJECT, { ...OBJECT, class: INT, word: "modification", fields: [] }],
    }
    vi.mocked(getProfile).mockResolvedValue({ data: both } as never)
    renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("navigation", { name: "Parts of the form" })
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
    fireEvent.keyDown(panel, { key: "Escape" })
    await savedBody()
    expect(
      await screen.findByText(/needs a field in the linked records' form part that points back/)
    ).toBeInTheDocument()
  })
})
