import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { importOntology, importProfile } from "@/api/app/sdk.gen"
import { SetupWizard } from "@/components/imports/setup-wizard"
import { projectFixture } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen", () => ({ importVocabulary: vi.fn(), importOntology: vi.fn(), importProfile: vi.fn() }))

function chooseFile(name: string) {
  fireEvent.change(screen.getByLabelText("File"), { target: { files: [new File(["x"], name)] } })
}

describe("SetupWizard", () => {
  it("walks through the steps; skipped steps import nothing", async () => {
    vi.mocked(importOntology)
      .mockResolvedValueOnce({ data: { project: null, report: { classes: 30 } } } as never)
      .mockResolvedValueOnce({ data: { project: projectFixture(), report: {} } } as never)
    renderWithProviders(<SetupWizard />)
    expect(screen.getByText("Vocabularies").closest("li")).toHaveAttribute("aria-current", "step")
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }))

    chooseFile("kur.ttl")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    fireEvent.click(await screen.findByRole("button", { name: "Import" }))
    expect(await screen.findByRole("link", { name: "KuR ontology" })).toBeInTheDocument()
    expect(screen.queryByLabelText("File")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Next" }))

    expect(screen.getByText("Form").closest("li")).toHaveAttribute("aria-current", "step")
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }))
    expect(screen.getByText("Setup finished. The imported projects:")).toBeInTheDocument()
    expect(importProfile).not.toHaveBeenCalled()
  })

  it("keeps finished steps when a later step fails", async () => {
    vi.mocked(importProfile).mockRejectedValue({ detail: "Import the ontology first." })
    renderWithProviders(<SetupWizard />)
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }))
    fireEvent.click(screen.getByRole("button", { name: "Skip this step" }))
    chooseFile("shapes.ttl")
    fireEvent.click(screen.getByRole("button", { name: "Check file" }))
    expect(await screen.findByText("Import the ontology first.")).toBeInTheDocument()
    expect(screen.getByText(/finished steps stay imported/)).toBeInTheDocument()
  })
})
