import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProfile, listSources, profileProperties, releaseClasses, updateProfile } from "@/api/app/sdk.gen"
import type { ProfileOut, PropertyCandidateOut, SourceOut } from "@/api/app/types.gen"
import { ProfileDesigner } from "@/components/profile-editor/profile-designer"
import { useSession } from "@/hooks/use-session"
import type { ClassForm } from "@/lib/class-forms"
import type { ProfileField } from "@/lib/profile-draft"
import { projectFixture, sessionFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")
vi.mock("@/hooks/use-session", () => ({ useSession: vi.fn() }))

/** WP-158: the settings of a page (class form): naming word, identifier of new records, default vocabularies; plain words. */
const EX = "https://example.org/onto/"
const DCT = "http://purl.org/dc/terms/"
const CRM = "http://www.cidoc-crm.org/cidoc-crm/"
const OBJ = EX + "Obj"
const MATERIAL = CRM + "E57_Material"
const SCHEME = "https://example.org/voc/materials"
const TECHNICAL = /https?:|crm:|dcterms|\bE\d+|SHACL|vocabulary_defaults/
const text = (property: string, label: string, order: number, extra: Partial<ProfileField> = {}): ProfileField => ({
  path: [{ property }],
  label: { en: label },
  obligation: "optional",
  value_kind: "text",
  widget: "text",
  order,
  ...extra,
})
const FORM: ClassForm = {
  class: OBJ,
  word: "object",
  groups: [],
  vocabulary_defaults: [],
  fields: [
    text(EX + "name", "Name", 10),
    text(EX + "remark", "Remarks", 20, { repeat_at: 0 }),
    text(DCT + "identifier", "Inventory number", 30),
    {
      ...text(CRM + "P45_consists_of", "Material", 40),
      value_kind: "concept",
      widget: "picker",
      target_class: MATERIAL,
      bindings: [],
    },
  ],
}
const PROFILE: ProfileOut = {
  revision: 3,
  widgets: { text: ["text"], concept: ["picker"] },
  ontology: { project: "kur", version: "1" },
  class_forms: [FORM],
  default_class: OBJ,
}
const IDENTIFIER = {
  uri: DCT + "identifier",
  label: { en: "Identifier" },
  definition: {},
  kind: "datatype",
  ranges: [],
  inherited: true,
  source: { project: "dc", version: "1", title: { en: "Terms" }, own: false },
  role: "identifier",
  reverse: false,
  inverse: null,
  reverse_label: {},
} as PropertyCandidateOut
const SOURCE: SourceOut = {
  id: 1,
  kind: "internal",
  title: { en: "Materials" },
  scheme_uri: SCHEME,
  project: "materials",
  license: null,
  published: true,
  capabilities: [],
}
const project = projectFixture({ slug: "prof", kind: "profile", origin: "continued", role: "editor" })

beforeEach(() => {
  vi.mocked(getProfile).mockResolvedValue({ data: structuredClone(PROFILE) } as never)
  vi.mocked(listSources).mockResolvedValue({ data: [SOURCE] } as never)
  vi.mocked(releaseClasses).mockResolvedValue({
    data: [{ uri: OBJ, label: { en: "E22 Human-Made Object" }, definition: {} }],
  } as never)
  vi.mocked(profileProperties).mockImplementation(
    async ({ query }) => ({ data: query.reverse ? [] : [IDENTIFIER] }) as never
  )
  vi.mocked(useSession).mockReturnValue(sessionFixture(true) as never)
  vi.mocked(updateProfile).mockImplementation(
    async ({ body }) => ({ data: { ...PROFILE, ...body, revision: 4 } }) as never
  )
})

const settings = () => {
  renderWithProviders(<ProfileDesigner project={project} />)
  return screen.findByRole("region", { name: "Settings of this page" })
}
const save = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(updateProfile).toHaveBeenCalled())
  return (vi.mocked(updateProfile).mock.calls[0][0].body.class_forms as ClassForm[])[0]
}

describe("page settings in the designer", () => {
  it("has no identifier choice: records get notations (ADR-0031 § 3)", async () => {
    const panel = await settings()
    expect(within(panel).queryByRole("combobox", { name: /identifier/i })).toBeNull()
    fireEvent.change(within(panel).getByRole("textbox", { name: "Naming word" }), { target: { value: "thing" } })
    expect(panel).not.toHaveTextContent(TECHNICAL)
    expect(Object.keys(await save()).sort()).toEqual(["class", "fields", "groups", "vocabulary_defaults", "word"])
  })

  it("shows the server's message about the naming word next to the input and stays in the designer", async () => {
    vi.mocked(updateProfile).mockRejectedValue({
      detail: "Invalid profile.",
      code: "profile.invalid",
      items: [
        {
          text: "class_forms.0.word: reserved",
          code: "profile.word_reserved",
          params: { field: "class_forms.0.word", word: "new" },
        },
      ],
    })
    const panel = await settings()
    const word = within(panel).getByRole("textbox", { name: "Naming word" })
    fireEvent.change(word, { target: { value: "new" } })
    await save()
    await waitFor(() => expect(word).toHaveAccessibleDescription(/The naming word “new” is reserved/))
    expect(word).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument()
  })

  it("edits the default vocabulary of each kind of term its fields use", async () => {
    const panel = await settings()
    const defaults = await within(panel).findByRole("group", { name: "Material" })
    fireEvent.click(await within(defaults).findByRole("button", { name: "Add a vocabulary" }))
    expect(panel).not.toHaveTextContent(TECHNICAL)
    expect((await save()).vocabulary_defaults).toEqual([
      { term_class: MATERIAL, bindings: [{ scheme: SCHEME, roots: [], select: "any", allow_manual: true }] },
    ])
  })

  it("says chapter and part, never group or section", async () => {
    const { container } = renderWithProviders(<ProfileDesigner project={project} />)
    await screen.findByRole("button", { name: "Edit chapters" })
    expect(screen.getByRole("navigation", { name: "Chapters of the form" })).toBeInTheDocument()
    expect(container).not.toHaveTextContent(/\b(groups?|sections?)\b/i)
  })
})
