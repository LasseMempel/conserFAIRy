import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { renderWithProviders } from "@/test/render"
import { RjsfPrototype } from "./RjsfPrototype"

describe("RJSF prototype", () => {
  it("shows conformance hints and removes the title hint once a title is entered", async () => {
    renderWithProviders(<RjsfPrototype />)
    const before = screen.getAllByRole("note").length
    expect(before).toBe(3) // title, material, conservator are mandatory
    await userEvent.type(screen.getByLabelText("Title"), "Fund 12")
    await waitFor(() => expect(screen.getAllByRole("note")).toHaveLength(before - 1))
  })

  it("renders the inline object three levels deep and the picker field", () => {
    renderWithProviders(<RjsfPrototype />)
    expect(screen.getByLabelText("Name")).toBeInTheDocument() // object > identifier > issuer > name
    expect(screen.getByRole("option", { name: "iron" })).toBeInTheDocument()
  })
})
