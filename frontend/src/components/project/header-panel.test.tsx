import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  getOntologyHeader, getProject, getScheme, registryProperties, resourceTree, updateOntologyHeader, updateScheme,
} from "@/api/app/sdk.gen"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { HeaderPanel } from "@/components/project/header-panel"
import { ProjectHeader } from "@/components/project/project-header"
import { useProject } from "@/hooks/use-projects"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({
  getScheme: vi.fn(), updateScheme: vi.fn(), getOntologyHeader: vi.fn(), updateOntologyHeader: vi.fn(), getProject: vi.fn(),
  registryProperties: vi.fn(), resourceTree: vi.fn(), deleteProject: vi.fn(),
}))

const prop = (name: string, patch: Record<string, unknown> = {}) => ({
  name, iri: `http://purl.org/dc/terms/${name}`, group: "dcterms", kind: "literal", lang: false, multi: false, visible: true,
  derived: false, csv_header: name, ...patch,
})
const HEADER_PROPS = [prop("title", { lang: true }), prop("license", { kind: "uri" }), prop("creator", { kind: "agent", multi: true })]
const SCHEME_PROPS = [...HEADER_PROPS, prop("hasTopConcept", { kind: "ref", multi: true, derived: true })]
const LICENSE = "https://creativecommons.org/licenses/by/4.0/"
const VOCAB = projectFixture({ slug: "thes", kind: "vocabulary", origin: "new", status: "draft", title: { en: "Materials" }, role: "owner" })
const ONTO = projectFixture({ slug: "onto", kind: "ontology", origin: "new", status: "draft", title: { en: "Damage" }, role: "owner" })
const scheme = (revision: number, title = "Materials") => ({ revision, data: { title: { en: title } } })

beforeEach(() => {
  vi.mocked(registryProperties).mockImplementation(async ({ path }) => ({ data: path.type === "owl:Ontology" ? HEADER_PROPS : SCHEME_PROPS }) as never)
  vi.mocked(resourceTree).mockResolvedValue({ data: [] } as never)
  vi.mocked(getScheme).mockResolvedValue({ data: scheme(4) } as never)
  vi.mocked(getOntologyHeader).mockResolvedValue({ data: { revision: 7, data: { title: { en: "Damage" } } } } as never)
})

/** The project header above the panel, both read from the project query, as on the project page. */
function Page({ fallback }: { fallback: ProjectDetailOut }) {
  const project = useProject(fallback.slug).data ?? fallback
  return <><ProjectHeader project={project} /><HeaderPanel project={project} /></>
}

const title = () => within(screen.getByRole("group", { name: "Title" }))

describe("HeaderPanel", () => {
  it("an owner edits title and license with the revision read; the project header then shows the new title", async () => {
    vi.mocked(getProject).mockResolvedValue({ data: VOCAB, response: { status: 200 } } as never)
    vi.mocked(updateScheme).mockImplementation(async ({ body }) => ({ data: { revision: 5, data: body.data } }) as never)
    renderWithProviders(<Page fallback={VOCAB} />)
    fireEvent.click(await screen.findByRole("button", { name: "Edit description" }))
    fireEvent.change(title().getByLabelText("English"), { target: { value: "Building materials" } })
    fireEvent.change(screen.getByLabelText("License"), { target: { value: LICENSE } })
    vi.mocked(getProject).mockResolvedValue({ data: { ...VOCAB, title: { en: "Building materials" } }, response: { status: 200 } } as never)
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateScheme).toHaveBeenCalled())
    expect(vi.mocked(updateScheme).mock.calls[0][0]).toMatchObject({
      path: { slug: "thes" }, body: { revision: 4, data: { title: { en: "Building materials" }, license: LICENSE } },
    })
    expect(await screen.findByRole("heading", { name: "Building materials" })).toBeInTheDocument()
    expect(screen.queryByRole("form")).toBeNull()
  })

  it("a stale save opens the conflict dialog; reload shows the current description", async () => {
    vi.mocked(updateScheme).mockRejectedValue({ detail: "Changed.", code: "header.stale", current: scheme(6, "Werkstoffe") })
    renderWithProviders(<HeaderPanel project={VOCAB} />)
    fireEvent.click(await screen.findByRole("button", { name: "Edit description" }))
    fireEvent.change(title().getByLabelText("English"), { target: { value: "Mine" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByRole("alertdialog", { name: "Someone else changed this project" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    await waitFor(() => expect(title().getByLabelText("English")).toHaveValue("Werkstoffe"))
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it.each([
    ["an editor", { role: "editor" as const }],
    ["a viewer", { role: "viewer" as const }],
    ["the owner of a fixed project", { origin: "frozen" }],
  ])("is read-only for %s", async (_, patch) => {
    renderWithProviders(<HeaderPanel project={{ ...VOCAB, ...patch }} />)
    expect(await screen.findByText("Materials")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit description" })).toBeNull()
  })

  it("describes a data model through its own endpoint, without top concepts", async () => {
    vi.mocked(updateOntologyHeader).mockImplementation(async ({ body }) => ({ data: { revision: 8, data: body.data } }) as never)
    renderWithProviders(<HeaderPanel project={ONTO} />)
    fireEvent.click(await screen.findByRole("button", { name: "Edit description" }))
    expect(getScheme).not.toHaveBeenCalled()
    expect(screen.queryByText(/Top concepts/)).toBeNull()
    fireEvent.change(title().getByLabelText("English"), { target: { value: "Damage atlas" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(updateOntologyHeader).toHaveBeenCalled())
    expect(vi.mocked(updateOntologyHeader).mock.calls[0][0].body).toEqual({ revision: 7, data: { title: { en: "Damage atlas" } } })
  })

  it("shows the prose version note of an imported data model only in the technical details (WP-120 D3)", async () => {
    const note = "RDFs Implementation (February 2024) of CIDOC-CRM 7.1.3"
    vi.mocked(getOntologyHeader).mockResolvedValue({ data: { revision: 7, data: { title: { und: "cidoc-crm" }, versionInfo: note } } } as never)
    renderWithProviders(<HeaderPanel project={{ ...ONTO, role: "viewer" }} />)
    expect(await screen.findByText("cidoc-crm")).toBeInTheDocument()
    expect(screen.queryByText(note)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Technical details" }))
    expect(await screen.findByText(note)).toBeInTheDocument()
    expect(screen.getByText("Version note")).toBeInTheDocument()
  })
})
