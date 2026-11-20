import { useState } from "react"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProject, listProjects, listRecords, listSources, searchRecords } from "@/api/app/sdk.gen"
import { RecordForm } from "@/components/record-form/record-form"
import type { Json, RootUi, Schema } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import fixture from "@/test/fixtures/record-schemas.json"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const structure = fixture.structure as unknown as Schema
const ui = fixture.ui as unknown as RootUi
const OBJ = "https://example.org/onto/Obj"
const TECHNICAL = /https?:|www\.|crm:|E22|P70/

function Harness({ initial = {}, readOnly = false }: { initial?: Json; readOnly?: boolean }) {
  const [data, setData] = useState<Json>(initial)
  const findings = useRecordFindings(structure, fixture.conformance as unknown as Schema, data)
  return (
    <>
      <RecordForm
        slug="doc"
        structure={structure}
        ui={ui}
        data={data}
        onChange={setData}
        errors={findings.errors}
        missing={findings.missing}
        issues={[]}
        readOnly={readOnly}
      />
      <output data-testid="data">{JSON.stringify(findings.data)}</output>
    </>
  )
}

const saved = () => JSON.parse(screen.getByTestId("data").textContent ?? "{}")
const reference = () => document.querySelector('[data-pointer="/P70_documents@Obj"]') as HTMLElement

function show(props: Parameters<typeof Harness>[0] = {}) {
  const result = renderWithProviders(<Harness {...props} />)
  fireEvent.click(screen.getByRole("checkbox", { name: "Optional" }))
  return result
}

const hit = (uri: string, label: string, project: string) => ({
  uri,
  label,
  project_title: { en: project },
  class_label: { en: "Object" },
})

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(listRecords).mockResolvedValue({ data: { items: [], count: 0 } } as never)
  vi.mocked(getProject).mockResolvedValue({
    data: { slug: "doc", effective_namespace: "https://w3id.org/cfy/doc/", pinned_profile: null },
    response: { status: 200 },
  } as never)
  vi.mocked(listProjects).mockResolvedValue({
    data: [{ slug: "other", title: { en: "Other documentation" }, effective_namespace: "https://w3id.org/cfy/other/" }],
  } as never)
  vi.mocked(searchRecords).mockResolvedValue({
    data: [
      { group: "project", hits: [hit("https://w3id.org/cfy/doc/KX2222", "Vase here", "This documentation")] },
      { group: "readable", hits: [hit("https://w3id.org/cfy/other/KX7777", "Vase there", "Other documentation")] },
      { group: "public", hits: [hit("https://w3id.org/cfy/pub/KX9999", "Vase public", "Public documentation")] },
    ],
  } as never)
})

describe("RecordPicker across projects (WP-160)", () => {
  it("lists hits in three groups in order; an own pick stores {ref}, a foreign one {uri, label}", async () => {
    show()
    fireEvent.change(within(reference()).getByLabelText("Object"), { target: { value: "Va" } })
    const groups = await within(reference()).findAllByRole("region")
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "In this project",
      "In your other projects",
      "Public",
    ])
    expect(vi.mocked(searchRecords).mock.calls[0][0]).toMatchObject({ query: { q: "Va", class: OBJ, slug: "doc" } })
    expect(within(groups[1]).getByText("Other documentation · Object")).toBeInTheDocument()
    fireEvent.click(within(groups[1]).getByRole("button", { name: "Vase there" }))
    expect(saved()).toMatchObject({
      "P70_documents@Obj": { uri: "https://w3id.org/cfy/other/KX7777", label: { en: "Vase there" } },
    })
    fireEvent.click(within(reference()).getByRole("button", { name: "Change" }))
    fireEvent.change(within(reference()).getByLabelText("Object"), { target: { value: "Vase" } })
    fireEvent.click(await within(reference()).findByRole("button", { name: "Vase here" }))
    expect(saved()).toMatchObject({ "P70_documents@Obj": { ref: "KX2222" } })
  })

  it("searches only from two characters on", async () => {
    show()
    fireEvent.change(within(reference()).getByLabelText("Object"), { target: { value: "V" } })
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(searchRecords).not.toHaveBeenCalled()
  })

  it("a web address by hand: http(s) is stored, javascript: and relative addresses are refused", () => {
    show()
    fireEvent.click(within(reference()).getByRole("button", { name: "Enter a web address" }))
    const input = within(reference()).getByLabelText("Object")
    const use = within(reference()).getByRole("button", { name: "Use this address" })
    for (const bad of ["javascript:alert(1)", "/records/KX2222", "KX2222"]) {
      fireEvent.change(input, { target: { value: bad } })
      expect(
        within(reference()).getByText("Enter a web address starting with http:// or https://.")
      ).toBeInTheDocument()
      expect(use).toBeDisabled()
    }
    expect(saved()).not.toHaveProperty("P70_documents@Obj")
    fireEvent.change(input, { target: { value: "https://example.org/thing" } })
    fireEvent.click(use)
    expect(saved()).toMatchObject({ "P70_documents@Obj": { uri: "https://example.org/thing" } })
  })

  it("a thing of a readable project links to its page with the project title", async () => {
    show({
      readOnly: true,
      initial: { "P70_documents@Obj": { uri: "https://w3id.org/cfy/other/KX7777", label: { de: "Vase" } } },
    })
    await waitFor(() =>
      expect(within(reference()).getByRole("link", { name: "Vase" })).toHaveAttribute("href", "/p/other/records/KX7777")
    )
    expect(within(reference()).getByText("Other documentation")).toBeInTheDocument()
  })

  it("an unreadable target shows its stored name and links to the address, nothing more", async () => {
    show({
      readOnly: true,
      initial: { "P70_documents@Obj": { uri: "https://w3id.org/cfy/gone/KX3333", label: { en: "Old vase" } } },
    })
    const link = within(reference()).getByRole("link", { name: "Old vase" })
    expect(link).toHaveAttribute("href", "https://w3id.org/cfy/gone/KX3333")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
    await waitFor(() => expect(listProjects).toHaveBeenCalled())
    expect(within(reference()).queryByText(/available|exist/i)).toBeNull()
  })

  it("shows no technical text while searching and picking (ADR-0023)", async () => {
    show()
    expect(reference().textContent).not.toMatch(TECHNICAL)
    fireEvent.change(within(reference()).getByLabelText("Object"), { target: { value: "Va" } })
    await within(reference()).findAllByRole("region")
    expect(reference().textContent).not.toMatch(TECHNICAL)
  })
})
