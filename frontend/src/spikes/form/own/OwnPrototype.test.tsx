import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { renderWithProviders } from "@/test/render"
import { OwnPrototype } from "./OwnPrototype"

describe("own renderer prototype", () => {
  it("shows conformance hints and removes the title hint once a title is entered", async () => {
    renderWithProviders(<OwnPrototype />)
    expect(screen.getAllByRole("note")).toHaveLength(3) // title, material, conservator are mandatory
    await userEvent.type(screen.getByLabelText("Title"), "Fund 12")
    await waitFor(() => expect(screen.getAllByRole("note")).toHaveLength(2))
  })

  it("hints never block saving; structure errors do", async () => {
    const onSave = vi.fn()
    renderWithProviders(<OwnPrototype onSave={onSave} />)
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({}))
    await userEvent.type(screen.getByLabelText("Date"), "2026-11-09")
    await userEvent.click(screen.getByRole("button", { name: "Add" }))
    await userEvent.type(screen.getByLabelText("Value"), "-5") // minimum 0 → structure error
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })
})
