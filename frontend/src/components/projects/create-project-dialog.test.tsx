import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  createProject,
  listOrganisations,
  listProjects,
  listReleases,
  pinProfile,
  releaseClasses,
  startProfile,
} from "@/api/app/sdk.gen"
import { CreateProjectDialog } from "@/components/projects/create-project-dialog"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const RELEASES = [
  { version: "0.2", created_at: "2026-11-01T10:00:00Z", created_by: null },
  { version: "0.3", created_at: "2026-11-10T10:00:00Z", created_by: null },
]

const KUR = "https://www.w3id.org/conservation/terms/ontology/"
const DATA_MODELS = [
  projectFixture({ slug: "draft-model", kind: "ontology", title: { en: "Unpublished model" }, status: "draft" }),
  projectFixture({ slug: "kur", kind: "ontology", title: { en: "KuR data model" } }),
]
const CLASSES = [
  { uri: KUR + "Eingriff", label: { en: "Intervention" }, definition: {} },
  { uri: KUR + "Objekt", label: { en: "Object" }, definition: { en: "A thing that is documented" } },
]

beforeEach(() => {
  vi.mocked(listProjects).mockImplementation(
    (options) =>
      Promise.resolve({
        data:
          options?.query?.kind === "ontology"
            ? DATA_MODELS
            : [
                projectFixture({ slug: "own-form", kind: "profile", title: { en: "Own form" }, visibility: "private" }),
                projectFixture({
                  slug: "kur-form",
                  kind: "profile",
                  title: { en: "KuR standard profile" },
                  visibility: "public",
                }),
              ],
      }) as never
  )
  vi.mocked(releaseClasses).mockResolvedValue({ data: CLASSES } as never)
  vi.mocked(startProfile).mockResolvedValue({ data: {} } as never)
  vi.mocked(listReleases).mockResolvedValue({ data: RELEASES } as never)
  vi.mocked(pinProfile).mockResolvedValue({ data: {} } as never)
  vi.mocked(listOrganisations).mockResolvedValue({ data: [] } as never)
})

function open() {
  renderWithProviders(<CreateProjectDialog />)
  fireEvent.click(screen.getByRole("button", { name: "New project" }))
}

/** A title too short for a short name opens "Advanced", where the short name is typed. */
function fill(title: string, slug: string) {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } })
  fireEvent.change(screen.getByLabelText("Short name"), { target: { value: slug } })
}

describe("CreateProjectDialog", () => {
  it("asks in plain words; short name and web address prefix are under Advanced (ADR-0023)", () => {
    open()
    expect(screen.getByRole("radio", { name: /^Document/ })).toBeChecked()
    expect(screen.getByRole("radio", { name: /^Define a form/ })).toBeInTheDocument()
    expect(screen.queryByLabelText("Short name")).toBeNull()
    expect(screen.getByRole("dialog")).not.toHaveTextContent(/slug|namespace|URI/i)
  })

  it("makes the short name from the title, checks edits and requires a title", () => {
    open()
    const submit = screen.getByRole("button", { name: "Create and start documenting" })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Mainzer Schälchen" } })
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
    expect(screen.getByLabelText("Short name")).toHaveValue("mainzer-schalchen")
    fireEvent.change(screen.getByLabelText("Short name"), { target: { value: "Bad Slug" } })
    expect(screen.getByText("Use 3–40 lowercase letters, digits and single hyphens.")).toBeInTheDocument()
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText("Short name"), { target: { value: "my-docs" } })
    expect(submit).toBeEnabled()
  })

  it("says when another project already uses the web address prefix, then opens the new project (WP-072)", async () => {
    const warnings = [
      {
        code: "uri_overlap",
        project: "taken",
        title: { en: "Taken project" },
        uri: false,
        namespace: true,
        elements: 0,
      },
    ]
    vi.mocked(createProject).mockResolvedValue({ data: { ...projectFixture({ slug: "my-voc" }), warnings } } as never)
    open()
    fill("V", "my-voc")
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    const dialog = await screen.findByRole("dialog")
    await waitFor(() => expect(dialog).toHaveTextContent("Another project already uses these web addresses"))
    expect(dialog).toHaveTextContent("Taken project: same web address prefix")
    fireEvent.click(screen.getByRole("button", { name: "Open project" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("sends the chosen kind and title", async () => {
    vi.mocked(createProject).mockResolvedValue({
      data: projectFixture({ slug: "my-voc", kind: "vocabulary" }),
    } as never)
    open()
    fireEvent.click(screen.getByRole("radio", { name: /^Build a vocabulary/ }))
    fireEvent.click(screen.getByRole("button", { name: "Add translation" }))
    fireEvent.change(screen.getByLabelText("Title in German"), { target: { value: "Mein Vokabular" } })
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My vocabulary" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() => expect(createProject).toHaveBeenCalled())
    expect(vi.mocked(createProject).mock.calls[0][0].body).toEqual({
      kind: "vocabulary",
      slug: "my-vocabulary",
      title: { de: "Mein Vokabular", en: "My vocabulary" },
      visibility: "private",
      namespace: undefined,
    })
    expect(pinProfile).not.toHaveBeenCalled()
  })

  it("documentation chooses the form in the same step: public form, newest version preselected (B5)", async () => {
    vi.mocked(createProject).mockResolvedValue({
      data: projectFixture({ slug: "mainz-bowl", kind: "documentation" }),
    } as never)
    open()
    await waitFor(() => expect(screen.getByLabelText("Version")).toHaveTextContent("0.3"))
    expect(screen.getByLabelText("Form")).toHaveTextContent("KuR standard profile")
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Mainz bowl" } })
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    await waitFor(() => expect(pinProfile).toHaveBeenCalled())
    expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({ kind: "documentation", slug: "mainz-bowl" })
    expect(vi.mocked(pinProfile).mock.calls[0][0]).toMatchObject({
      path: { slug: "mainz-bowl" },
      body: { profile: "kur-form", version: "0.3" },
    })
  })

  it("shows server errors at the field", async () => {
    vi.mocked(createProject).mockRejectedValue({
      detail: [{ loc: ["body", "payload", "slug"], msg: "slug 'admin' is reserved" }],
    })
    open()
    fill("x", "admin")
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    expect(await screen.findByText("slug 'admin' is reserved")).toBeInTheDocument()
  })

  it("a prefix ending with “:” asks for the project's web address and sends it (WP-224)", async () => {
    vi.mocked(createProject).mockResolvedValue({ data: projectFixture({ slug: "tagged" }) } as never)
    open()
    fill("x", "tagged")
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
    const submit = screen.getByRole("button", { name: "Create and start documenting" })
    expect(screen.queryByLabelText("Web address of the project")).toBeNull()
    fireEvent.change(screen.getByLabelText("Web address prefix (optional)"), {
      target: { value: "tag:example.org,2026:" },
    })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText("Web address of the project"), {
      target: { value: "tag:example.org,2026:docs" },
    })
    fireEvent.click(submit)
    await waitFor(() => expect(createProject).toHaveBeenCalled())
    expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({
      namespace: "tag:example.org,2026:",
      uri: "tag:example.org,2026:docs",
    })
  })

  it("forgets a typed project address once the prefix no longer ends with “:”", async () => {
    vi.mocked(createProject).mockResolvedValue({ data: projectFixture({ slug: "tagged" }) } as never)
    open()
    fill("x", "tagged")
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
    const prefix = screen.getByLabelText("Web address prefix (optional)")
    fireEvent.change(prefix, { target: { value: "urn:example:" } })
    fireEvent.change(screen.getByLabelText("Web address of the project"), { target: { value: "urn:example:p" } })
    fireEvent.change(prefix, { target: { value: "urn:example/" } })
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    await waitFor(() => expect(createProject).toHaveBeenCalled())
    expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({ namespace: "urn:example/", uri: undefined })
  })

  it("shows a taken slug (409 with field) at the short name, not as an alert", async () => {
    vi.mocked(createProject).mockRejectedValue({ detail: "Slug 'taken' is already taken.", field: "slug" })
    open()
    fill("x", "taken")
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    expect(await screen.findByText("Slug 'taken' is already taken.")).toBeInTheDocument()
    expect(screen.getByLabelText("Short name")).toHaveAttribute("aria-invalid", "true")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("shows other server errors as an alert", async () => {
    vi.mocked(createProject).mockRejectedValue({ detail: "Something else failed." })
    open()
    fill("x", "other")
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something else failed.")
  })

  it("shows server field errors that have no input of their own (nested title language)", async () => {
    vi.mocked(createProject).mockRejectedValue({
      detail: [{ loc: ["body", "payload", "title", "de"], msg: "String should have at most 500 characters" }],
    })
    open()
    fill("x", "long-title")
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("String should have at most 500 characters")
  })

  it("shows a generic alert for non-JSON errors", async () => {
    vi.mocked(createProject).mockRejectedValue("<html>502 Bad Gateway</html>")
    open()
    fill("x", "gateway")
    fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.")
  })

  describe("define a form (WP-112)", () => {
    const chooseForm = async () => {
      fireEvent.click(screen.getByRole("radio", { name: /^Define a form/ }))
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Object form" } })
      await waitFor(() => expect(screen.getByLabelText("Version")).toHaveTextContent("0.3"))
    }

    it("chooses the data model, what is documented and the license, then opens the empty designer", async () => {
      vi.mocked(createProject).mockResolvedValue({
        data: projectFixture({ slug: "object-form", kind: "profile" }),
      } as never)
      const { router } = renderWithProviders(<CreateProjectDialog />)
      fireEvent.click(screen.getByRole("button", { name: "New project" }))
      await chooseForm()
      expect(screen.getByLabelText("Data model")).toHaveTextContent("KuR data model")
      expect(screen.getByRole("radio", { name: /^CC BY 4\.0/ })).toBeChecked()
      const submit = screen.getByRole("button", { name: "Create and add fields" })
      expect(submit).toBeDisabled()
      fireEvent.change(screen.getByLabelText("Search by name or description"), { target: { value: "documented" } })
      expect(screen.queryByRole("button", { name: "Intervention" })).toBeNull()
      fireEvent.click(await screen.findByRole("button", { name: /^Object/ }))
      expect(screen.getByRole("button", { name: /^Object/ })).toHaveAttribute("aria-pressed", "true")
      fireEvent.click(screen.getByRole("radio", { name: /^CC0 1\.0/ }))
      fireEvent.click(submit)
      await waitFor(() => expect(startProfile).toHaveBeenCalled())
      expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({
        kind: "profile",
        slug: "object-form",
        license: "https://creativecommons.org/publicdomain/zero/1.0/",
      })
      expect(vi.mocked(startProfile).mock.calls[0][0]).toMatchObject({
        path: { slug: "object-form" },
        body: { ontology: "kur", version: "0.3", default_class: KUR + "Objekt" },
      })
      expect(vi.mocked(releaseClasses).mock.calls[0][0]).toMatchObject({ path: { slug: "kur", version: "0.3" } })
      await waitFor(() => expect(router.state.location.pathname).toBe("/p/object-form/form"))
    })

    it("offers only published data models and shows no web addresses or class codes (ADR-0023)", async () => {
      open()
      await chooseForm()
      await screen.findByRole("button", { name: /^Object/ })
      expect(screen.getByRole("dialog")).not.toHaveTextContent(/http|www\.|Eingriff|Objekt|crm:/)
      fireEvent.pointerDown(screen.getByRole("combobox", { name: "Data model" }), {
        button: 0,
        ctrlKey: false,
        pointerType: "mouse",
      })
      expect(await screen.findByRole("option", { name: "KuR data model" })).toBeInTheDocument()
      expect(screen.queryByRole("option", { name: "Unpublished model" })).toBeNull()
    })

    it("another license needs a web address", async () => {
      open()
      await chooseForm()
      fireEvent.click(await screen.findByRole("button", { name: /^Object/ }))
      fireEvent.click(screen.getByRole("radio", { name: "Another license" }))
      const submit = screen.getByRole("button", { name: "Create and add fields" })
      expect(submit).toBeDisabled()
      fireEvent.change(screen.getByLabelText("Web address of the license"), { target: { value: "not a link" } })
      expect(screen.getByText("Enter a web address starting with https:// or http://.")).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText("Web address of the license"), {
        target: { value: "https://example.org/license" },
      })
      expect(submit).toBeEnabled()
    })
  })
  describe("a data model (WP-119)", () => {
    beforeEach(() =>
      vi
        .mocked(createProject)
        .mockResolvedValue({ data: projectFixture({ slug: "my-model", kind: "ontology" }) } as never)
    )
    const chooseModel = () => {
      open()
      fireEvent.click(screen.getByRole("radio", { name: /^Build a data model/ }))
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My conservation ontology" } })
    }

    it("starts empty by default and sends nothing to build on", async () => {
      chooseModel()
      expect(screen.getByRole("radio", { name: "Start empty" })).toBeChecked()
      fireEvent.click(screen.getByRole("button", { name: "Create" }))
      await waitFor(() => expect(createProject).toHaveBeenCalled())
      expect(vi.mocked(createProject).mock.calls[0][0].body).not.toHaveProperty("builds_on", expect.anything())
    })

    it("builds on the newest version of a published data model, without web addresses (ADR-0023)", async () => {
      chooseModel()
      fireEvent.click(screen.getByRole("radio", { name: /^Build on an existing data model/ }))
      await waitFor(() => expect(screen.getByRole("combobox", { name: "Version" })).toHaveTextContent("0.3"))
      expect(screen.getByRole("combobox", { name: "Data model" })).toHaveTextContent("KuR data model")
      expect(screen.getByRole("dialog")).not.toHaveTextContent(/http|www\.|namespace/i)
      fireEvent.click(screen.getByRole("button", { name: "Create" }))
      await waitFor(() => expect(createProject).toHaveBeenCalled())
      expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({
        kind: "ontology",
        slug: "my-conservation-ontology",
        title: { en: "My conservation ontology" },
        builds_on: [{ project: "kur", version: "0.3" }],
      })
    })
  })

  describe("belongs to (WP-185)", () => {
    const organisation = (segment: string, name: string, role: "admin" | "member" | null) => ({
      segment,
      name: { en: name },
      identifiers: [],
      uri: `https://w3id.org/cfy/${segment}/`,
      role,
    })

    it("is not asked of people without an organisation; other organisations do not count", async () => {
      vi.mocked(listOrganisations).mockResolvedValue({ data: [organisation("leiza", "LEIZA", null)] } as never)
      open()
      await waitFor(() => expect(listOrganisations).toHaveBeenCalled())
      expect(screen.queryByText("Belongs to")).toBeNull()
    })

    it("offers personal or one's organisations and sends the chosen one, in plain words", async () => {
      vi.mocked(listOrganisations).mockResolvedValue({
        data: [organisation("werkstatt", "Conservation workshop", "member"), organisation("leiza", "LEIZA", null)],
      } as never)
      vi.mocked(createProject).mockResolvedValue({
        data: projectFixture({ slug: "pin", kind: "documentation" }),
      } as never)
      open()
      const choice = await screen.findByRole("combobox", { name: "Belongs to" })
      expect(choice).toHaveTextContent("Me (personal project)")
      fireEvent.pointerDown(choice, { button: 0, ctrlKey: false, pointerType: "mouse" })
      expect(screen.queryByRole("option", { name: "LEIZA" })).toBeNull()
      fireEvent.click(await screen.findByRole("option", { name: "Conservation workshop" }))
      expect(screen.getByRole("dialog")).not.toHaveTextContent(/werkstatt|https?:/)
      fill("P", "bronze-pin")
      fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
      await waitFor(() => expect(createProject).toHaveBeenCalled())
      expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({
        slug: "bronze-pin",
        organisation: "werkstatt",
      })
    })

    it("starts with the organisation it was opened for and sends it; it stays changeable (WP-204)", async () => {
      vi.mocked(listOrganisations).mockResolvedValue({
        data: [organisation("werkstatt", "Conservation workshop", "member")],
      } as never)
      vi.mocked(createProject).mockResolvedValue({
        data: projectFixture({ slug: "bronze-pin", kind: "documentation" }),
      } as never)
      renderWithProviders(<CreateProjectDialog organisation="werkstatt" />)
      fireEvent.click(screen.getByRole("button", { name: "New project" }))
      const choice = await screen.findByRole("combobox", { name: "Belongs to" })
      await waitFor(() => expect(choice).toHaveTextContent("Conservation workshop"))
      expect(choice).toBeEnabled()
      fill("P", "bronze-pin")
      fireEvent.click(screen.getByRole("button", { name: "Create and start documenting" }))
      await waitFor(() => expect(createProject).toHaveBeenCalled())
      expect(vi.mocked(createProject).mock.calls[0][0].body).toMatchObject({ organisation: "werkstatt" })
    })

    it("starts as personal without a preset, also for members of an organisation", async () => {
      vi.mocked(listOrganisations).mockResolvedValue({
        data: [organisation("werkstatt", "Conservation workshop", "member")],
      } as never)
      open()
      expect(await screen.findByRole("combobox", { name: "Belongs to" })).toHaveTextContent("Me (personal project)")
    })
  })
})
