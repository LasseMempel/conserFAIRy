import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createRelease, listReleases } from "@/api/app/sdk.gen"
import { PublishVersionDialog } from "@/components/project/publish-version-dialog"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const RELEASE = { created_at: "2026-11-10T10:00:00Z", created_by: null }
const FORMAT = "For example 1.0: letters, digits, dots and hyphens, no spaces."

async function openDialog(versions: string[]) {
  vi.mocked(listReleases).mockResolvedValue({ data: versions.map((version) => ({ version, ...RELEASE })) } as never)
  renderWithProviders(<PublishVersionDialog slug="prof" />)
  await waitFor(() => expect(listReleases).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 0))
  fireEvent.click(screen.getByRole("button", { name: "Publish version" }))
  return (await screen.findByLabelText("Version")) as HTMLInputElement
}

beforeEach(() => vi.clearAllMocks())

describe("PublishVersionDialog", () => {
  it("suggests the number after the latest version and shows the format", async () => {
    const input = await openDialog(["0.9", "1.0"])
    expect(input.value).toBe("1.1")
    expect(screen.getByText(FORMAT)).toBeInTheDocument()
  })

  it("suggests 1.0 for the first version", async () => {
    expect((await openDialog([])).value).toBe("1.0")
  })

  it("refuses a version with a space at the field before sending", async () => {
    const input = await openDialog([])
    fireEvent.change(input, { target: { value: "Version 1" } })
    expect(screen.getByRole("alert")).toHaveTextContent("“Version 1” cannot be used as a version")
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled()
    fireEvent.submit(input.closest("form")!)
    expect(createRelease).not.toHaveBeenCalled()
  })

  it("shows a refused version from the server at the field", async () => {
    vi.mocked(createRelease).mockRejectedValue({
      detail: [
        {
          type: "string_pattern_mismatch",
          loc: ["body", "data", "version"],
          msg: "String should match pattern",
          ctx: { pattern: "^[A-Za-z0-9][A-Za-z0-9.-]{0,49}$" },
        },
      ],
    })
    const input = await openDialog([])
    fireEvent.click(screen.getByRole("button", { name: "Publish" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The value does not have the expected form.")
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText(FORMAT)).toBeInTheDocument()
    expect(screen.queryByText("String should match pattern")).toBeNull()
  })

  it("shows a version that already exists at the field", async () => {
    vi.mocked(createRelease).mockRejectedValue({
      detail: "Version '1.0' already exists.",
      field: "version",
      code: "release.version_exists",
      params: { version: "1.0" },
    })
    await openDialog([])
    fireEvent.click(screen.getByRole("button", { name: "Publish" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Version “1.0” already exists. Choose another number.")
  })
})
