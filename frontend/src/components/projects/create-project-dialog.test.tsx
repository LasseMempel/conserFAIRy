import { fireEvent, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { createProject } from "@/api/app/sdk.gen"
import { CreateProjectDialog } from "@/components/projects/create-project-dialog"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ createProject: vi.fn() }))

function open() {
  renderWithProviders(<CreateProjectDialog />)
  fireEvent.click(screen.getByRole("button", { name: "New project" }))
}

describe("CreateProjectDialog", () => {
  it("checks the slug and requires a title", () => {
    open()
    const submit = screen.getByRole("button", { name: "Create" })
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "Bad Slug" } })
    expect(screen.getByText("Use 3–40 lowercase letters, digits and single hyphens.")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "my-docs" } })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "My docs" } })
    expect(submit).toBeEnabled()
  })

  it("sends the chosen kind and title", async () => {
    vi.mocked(createProject).mockResolvedValue({ data: projectFixture({ slug: "my-voc", kind: "vocabulary" }) } as never)
    open()
    fireEvent.click(screen.getByRole("radio", { name: "Vocabulary" }))
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "my-voc" } })
    fireEvent.change(screen.getByLabelText("Title (German)"), { target: { value: "Mein Vokabular" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() => expect(createProject).toHaveBeenCalled())
    expect(vi.mocked(createProject).mock.calls[0][0].body).toEqual({
      kind: "vocabulary", slug: "my-voc", title: { de: "Mein Vokabular" }, visibility: "private", namespace: undefined,
    })
  })

  it("shows server errors at the field", async () => {
    vi.mocked(createProject).mockRejectedValue({ detail: [{ loc: ["body", "payload", "slug"], msg: "slug 'admin' is reserved" }] })
    open()
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "admin" } })
    fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(await screen.findByText("slug 'admin' is reserved")).toBeInTheDocument()
  })

  it("shows a taken slug (409 with field) at the slug input, not as an alert", async () => {
    vi.mocked(createProject).mockRejectedValue({ detail: "Slug 'taken' is already taken.", field: "slug" })
    open()
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "taken" } })
    fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(await screen.findByText("Slug 'taken' is already taken.")).toBeInTheDocument()
    expect(screen.getByLabelText("Short name (slug)")).toHaveAttribute("aria-invalid", "true")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("shows other server errors as an alert", async () => {
    vi.mocked(createProject).mockRejectedValue({ detail: "Something else failed." })
    open()
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "other" } })
    fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something else failed.")
  })

  it("shows server field errors that have no input of their own (nested title language)", async () => {
    vi.mocked(createProject).mockRejectedValue({
      detail: [{ loc: ["body", "payload", "title", "de"], msg: "String should have at most 500 characters" }],
    })
    open()
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "long-title" } })
    fireEvent.change(screen.getByLabelText("Title (German)"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("String should have at most 500 characters")
  })

  it("shows a generic alert for non-JSON errors", async () => {
    vi.mocked(createProject).mockRejectedValue("<html>502 Bad Gateway</html>")
    open()
    fireEvent.change(screen.getByLabelText("Short name (slug)"), { target: { value: "gateway" } })
    fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "x" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.")
  })
})
