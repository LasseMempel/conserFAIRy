import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ProblemAlert } from "@/components/problem-alert"
import { toProblem } from "@/lib/api-errors"
import { renderWithProviders } from "@/test/render"

const CYCLE = {
  detail: "Invalid hierarchy.",
  code: "resource.hierarchy",
  params: {},
  errors: ["broader: 'https://example.org/a' would create a cycle"],
  items: [
    {
      code: "resource.cycle",
      params: { label: { en: "<b>Crack</b>" } },
      text: "broader: 'https://example.org/a' would create a cycle",
    },
  ],
}

describe("ProblemAlert", () => {
  it("shows the translated sentence; the server text only inside the closed technical details", () => {
    const { container } = renderWithProviders(<ProblemAlert problem={toProblem(CYCLE)} />)
    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent("The entry would end up below itself.")
    expect(alert).not.toHaveTextContent(/https?:|Invalid hierarchy/)
    fireEvent.click(screen.getByRole("button", { name: "Technical details" }))
    expect(alert).toHaveTextContent("Invalid hierarchy.")
    expect(alert).toHaveTextContent("broader: 'https://example.org/a' would create a cycle")
    expect(container.querySelector("b")).toBeNull()
  })

  it("renders params as text, never as HTML (ADR-0018)", () => {
    const { container } = renderWithProviders(<ProblemAlert problem={toProblem(CYCLE)} />)
    expect(screen.getByText("“<b>Crack</b>” would end up below itself.")).toBeInTheDocument()
    expect(container.querySelector("b")).toBeNull()
  })

  it("shows an unconverted service error as before, without a technical panel", () => {
    renderWithProviders(<ProblemAlert problem={toProblem({ detail: "Version '1.0' already exists." })} />)
    expect(screen.getByRole("alert")).toHaveTextContent("Version '1.0' already exists.")
    expect(screen.queryByRole("button", { name: "Technical details" })).toBeNull()
  })
})
