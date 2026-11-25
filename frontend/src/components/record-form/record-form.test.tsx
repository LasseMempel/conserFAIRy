import { useState } from "react"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProject, listProjects, listRecords, listSources, recordIdentifiers, searchRecords } from "@/api/app/sdk.gen"
import type { StoredIssue } from "@/components/record-form/form-context"
import { RecordForm } from "@/components/record-form/record-form"
import type { Json, RootUi, Schema } from "@/components/record-form/schema"
import { useRecordFindings } from "@/components/record-form/use-record-findings"
import fixture from "@/test/fixtures/record-schemas.json"
import { renderWithProviders } from "@/test/render"

vi.mock("@/api/app/sdk.gen")

const structure = fixture.structure as unknown as Schema
const conformance = fixture.conformance as unknown as Schema
const ui = fixture.ui as unknown as RootUi

function Harness({
  initial = {},
  readOnly = false,
  issues = [],
}: {
  initial?: Json
  readOnly?: boolean
  issues?: StoredIssue[]
}) {
  const [data, setData] = useState<Json>(initial)
  const findings = useRecordFindings(structure, conformance, data)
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
        issues={issues}
        readOnly={readOnly}
      />
      <output data-testid="data">{JSON.stringify(findings.data)}</output>
    </>
  )
}

function show(props: Parameters<typeof Harness>[0] = {}) {
  return renderWithProviders(<Harness {...props} />)
}

const saved = () => JSON.parse(screen.getByTestId("data").textContent ?? "{}")
const field = (pointer: string) => document.querySelector(`[data-pointer="${pointer}"]`) as HTMLElement
const showLevel = (level: string) => fireEvent.click(screen.getByRole("checkbox", { name: level }))

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(listSources).mockResolvedValue({ data: [] } as never)
  vi.mocked(recordIdentifiers).mockResolvedValue({ data: ["X878732"] } as never)
  vi.mocked(listRecords).mockResolvedValue({ data: { items: [], count: 0 } } as never)
})

describe("RecordForm constructs", () => {
  it("text: a mandatory field shows its hint until it is filled", () => {
    show()
    expect(within(field("/name")).getByRole("note")).toHaveTextContent("Required: please fill in.")
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Record 1" } })
    expect(saved()).toEqual({ name: "Record 1" })
    expect(within(field("/name")).queryByRole("note")).toBeNull()
  })

  it("textarea, number and yes/no (optional, shown via the filter)", () => {
    show()
    expect(screen.queryByLabelText("Note")).toBeNull()
    showLevel("Optional")
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "long\ntext" } })
    fireEvent.change(screen.getByLabelText("Count"), { target: { value: "3" } })
    const flag = screen.getByRole("radiogroup", { name: "Flag" })
    expect(within(flag).getByRole("radio", { name: "Not stated" })).toBeChecked() // WP-069 D2: nothing stored by default
    expect(saved()).not.toHaveProperty("flag")
    fireEvent.click(within(flag).getByRole("radio", { name: "No" }))
    expect(saved()).toMatchObject({ note: "long\ntext", count: 3, flag: false }) // "No" is a value
    fireEvent.click(within(flag).getByRole("radio", { name: "Not stated" }))
    expect(saved()).not.toHaveProperty("flag")
  })

  it("intermediate step: a recommended date below a time-span step; free text stays possible", () => {
    show()
    expect(screen.queryByLabelText("Date")).toBeNull()
    showLevel("Recommended")
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "1990er" } })
    expect(saved()).toMatchObject({ "P4_has_time-span": { P82_at_some_time_within: "1990er" } })
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-01-01" } })
    expect(saved()).toMatchObject({ "P4_has_time-span": { P82_at_some_time_within: "2026-01-01" } })
  })

  it("date: the calendar writes YYYY-MM-DD", async () => {
    show()
    showLevel("Recommended")
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-03-10" } })
    fireEvent.click(screen.getByRole("button", { name: "Pick a date from the calendar" }))
    const grid = await screen.findByRole("grid")
    fireEvent.click(within(grid).getByText("21"))
    expect(saved()).toMatchObject({ "P4_has_time-span": { P82_at_some_time_within: "2026-03-21" } })
  })

  it("few options: radio group with labels (local name without one), stores the IRI", () => {
    show()
    showLevel("Optional")
    const unit = screen.getByRole("radiogroup", { name: "Unit" })
    expect(
      within(unit)
        .getAllByRole("radio")
        .map((r) => r.closest("div")?.textContent)
    ).toEqual(["metre", "CentiM", "Not stated"])
    fireEvent.click(within(unit).getByRole("radio", { name: "metre" }))
    expect(saved()).toMatchObject({ unit: "http://qudt.org/vocab/unit/M" })
  })

  it("number options store numbers (WP-069 review)", () => {
    show()
    showLevel("Optional")
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Grade" })).getByRole("radio", { name: "2" }))
    expect(saved()).toMatchObject({ grade: 2 })
  })

  it("more than five options: a select", async () => {
    show()
    showLevel("Optional")
    fireEvent.pointerDown(screen.getByRole("combobox", { name: "Stage" }), {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    })
    fireEvent.click(await screen.findByRole("option", { name: "six" }))
    expect(saved()).toMatchObject({ stage: "six" })
  })

  it("uri and text-or-uri (conditional fields are shown by default)", () => {
    show()
    fireEvent.change(screen.getByLabelText("Creator"), { target: { value: "Jane Doe" } })
    showLevel("Optional")
    fireEvent.change(screen.getByLabelText("Site"), { target: { value: "https://example.org/site" } })
    expect(saved()).toMatchObject({ "^P94_has_created": "Jane Doe", site: "https://example.org/site" })
  })

  it("repeatable concept field renders the vocabulary picker per entry", async () => {
    show()
    showLevel("Optional")
    fireEvent.click(within(field("/type")).getByRole("button", { name: "Add" }))
    expect(await within(field("/type")).findByRole("button", { name: "Choose a term…" })).toBeInTheDocument()
  })

  it("repeating inline section: add an entry, reveal its optional field, remove it", () => {
    show()
    const section = screen.getByRole("group", { name: /^Part/ })
    fireEvent.click(within(section).getByRole("button", { name: "Add" }))
    fireEvent.click(within(section).getByRole("button", { name: "Show 1 more field" }))
    fireEvent.change(within(section).getByLabelText("Part note"), { target: { value: "first" } })
    expect(saved()).toMatchObject({ "P70_documents@Part": [{ partNote: "first" }] })
    fireEvent.click(within(section).getByRole("button", { name: "Remove" }))
    expect(saved()).not.toHaveProperty("P70_documents@Part")
  })

  it("reference: a local ID with suggestions from the project, or a web address in the picker", async () => {
    show()
    showLevel("Optional")
    const reference = field("/P70_documents@Obj")
    fireEvent.click(within(reference).getByRole("button", { name: "Own ID (e.g. inventory number)" }))
    const input = within(reference).getByLabelText("Object")
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: "X87" } })
    fireEvent.click(await within(reference).findByRole("button", { name: "X878732" }))
    expect(saved()).toMatchObject({ "P70_documents@Obj": { identifier: "X878732" } })
    await waitFor(() => expect(recordIdentifiers).toHaveBeenCalled())
    expect(vi.mocked(recordIdentifiers).mock.calls[0][0]).toMatchObject({
      query: { class: "https://example.org/onto/Obj", q: "X87" },
    })
    fireEvent.click(within(reference).getByRole("button", { name: "Pick a record" }))
    fireEvent.click(within(reference).getByRole("button", { name: "Enter a web address" }))
    fireEvent.change(within(reference).getByLabelText("Object"), { target: { value: "https://example.org/x" } })
    fireEvent.click(within(reference).getByRole("button", { name: "Use this address" }))
    expect(saved()).toMatchObject({ "P70_documents@Obj": { uri: "https://example.org/x" } })
  })

  it("field with inner steps: own value under @value, inner fields below", () => {
    show()
    showLevel("Optional")
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "T" } })
    fireEvent.change(screen.getByLabelText("Title language"), { target: { value: "de" } })
    expect(saved()).toMatchObject({ title: { "@value": "T", lang: "de" } })
  })

  it("drill-down beyond inline level 3 (ADR-0022)", () => {
    show()
    showLevel("Optional")
    expect(screen.queryByLabelText("Deep value")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Open part" }))
    fireEvent.change(screen.getByLabelText("Deep value"), { target: { value: "deep" } })
    expect(saved()).toEqual({ a: { b: { c: { d: { deep: "deep" } } } } })
    fireEvent.click(screen.getByRole("button", { name: "Back to the whole record" }))
    expect(screen.getByRole("link", { name: "Basics" })).toBeInTheDocument()
  })
})

describe("RecordForm behaviour", () => {
  it("groups become a section navigation", () => {
    show()
    const nav = screen.getByRole("navigation", { name: "Chapters of the form" })
    expect(
      within(nav)
        .getAllByRole("link")
        .map((a) => a.textContent)
    ).toEqual(["Basics", "Parts", "The same thing elsewhere"])
  })

  it("filled fields and fields with structure errors are always shown", () => {
    show({ initial: { note: "kept", count: "not a number" } })
    expect(screen.getByLabelText("Note")).toHaveValue("kept")
    expect(within(field("/count")).getByText("Invalid value: fix before saving.")).toBeInTheDocument()
  })

  it("the filter is remembered per browser", () => {
    const first = show()
    showLevel("Optional")
    first.unmount()
    show()
    expect(screen.getByRole("checkbox", { name: "Optional" })).toBeChecked()
  })

  it("shows stored issues other than missing values: violations destructive, warnings muted", () => {
    show({
      initial: { site: "x", name: "n" },
      issues: [
        { path: "/site", level: "violation", code: "value.format", message: "issues.value_format" },
        { path: "/name", level: "warning", code: "reference.identifier", message: "issues.reference_identifier" },
      ],
    })
    const note = within(field("/site")).getByRole("note")
    expect(note).toHaveTextContent("Value does not have the expected format.")
    expect(note).toHaveClass("text-destructive")
    expect(within(field("/name")).getByRole("note")).toHaveClass("text-muted-foreground")
  })

  it("read-only: no add or remove, inputs not editable", () => {
    show({ readOnly: true, initial: { name: "n" } })
    expect(screen.getByLabelText("Name")).toHaveAttribute("readonly")
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull()
  })
})

describe("The same thing elsewhere (WP-162)", () => {
  const vase = {
    uri: "https://w3id.org/cfy/b/VS7777",
    label: "Vase of B",
    project_title: { en: "B" },
    class_label: { en: "Vase" },
  }
  const section = () => screen.getByRole("region", { name: "The same thing elsewhere" })

  beforeEach(() => {
    vi.mocked(getProject).mockResolvedValue({
      data: { slug: "doc", effective_namespace: "https://w3id.org/cfy/doc/", pinned_profile: null },
    } as never)
    vi.mocked(listProjects).mockResolvedValue({
      data: [{ slug: "b", title: { en: "B" }, effective_namespace: "https://w3id.org/cfy/b/" }],
    } as never)
    vi.mocked(searchRecords).mockResolvedValue({
      data: [{ group: "readable", hits: [vase] }],
    } as never)
  })

  it("both lists search any class and are saved as their own keys", async () => {
    show()
    fireEvent.change(within(section()).getByRole("textbox", { name: "The same thing" }), { target: { value: "Vase" } })
    fireEvent.click(await within(section()).findByRole("button", { name: "Vase of B" }))
    expect(vi.mocked(searchRecords).mock.calls[0][0]).toMatchObject({ query: { q: "Vase", class: "", slug: "doc" } })
    const unchecked = within(section()).getByRole("textbox", { name: "Describes the same thing, not checked" })
    fireEvent.change(unchecked, { target: { value: "Va" } })
    fireEvent.click(await within(section()).findByRole("button", { name: "Vase of B" }))
    fireEvent.click(within(section()).getAllByRole("button", { name: "Enter a web address" })[1])
    fireEvent.change(within(section()).getByRole("textbox", { name: "Describes the same thing, not checked" }), {
      target: { value: "https://example.org/thing" },
    })
    fireEvent.click(within(section()).getByRole("button", { name: "Use this address" }))
    const link = { uri: vase.uri, label: { en: "Vase of B" } }
    expect(saved()).toEqual({ sameAs: [link], seeAlso: [link, { uri: "https://example.org/thing" }] })
    fireEvent.click(within(section()).getAllByRole("button", { name: "Change" })[0])
    expect(saved()).toEqual({ seeAlso: [link, { uri: "https://example.org/thing" }] })
  })

  it("viewers see the links read-only: an entry in the app opens its page, else the address", async () => {
    show({
      readOnly: true,
      initial: { sameAs: [{ uri: vase.uri, label: { en: "Vase of B" } }], seeAlso: [{ uri: "https://example.org/x" }] },
    })
    await waitFor(() =>
      expect(within(section()).getByRole("link", { name: "Vase of B" })).toHaveAttribute("href", "/p/b/records/VS7777")
    )
    const address = within(section()).getByRole("link", { name: "https://example.org/x" })
    expect(address).toHaveAttribute("rel", "noopener noreferrer")
    expect(within(section()).queryByRole("textbox")).toBeNull()
    expect(within(section()).queryByRole("button")).toBeNull()
  })
})
