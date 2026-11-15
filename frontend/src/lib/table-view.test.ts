import { afterEach, describe, expect, it, vi } from "vitest"
import type { PropertyOut } from "@/api/app/types.gen"
import {
  columnAbilities,
  DEFAULT_VIEW,
  parseView,
  pickableColumns,
  readTableView,
  shownColumns,
  toQuery,
  writeTableView,
} from "@/lib/table-view"

const prop = (name: string, extra: Partial<PropertyOut> = {}): PropertyOut => ({
  name,
  iri: `skos:${name}`,
  group: "skos",
  kind: "literal",
  lang: false,
  multi: false,
  visible: false,
  derived: false,
  csv_header: name,
  ...extra,
})
const PROPERTIES = [
  prop("prefLabel", { lang: true, visible: true }),
  prop("notation", { visible: true }),
  prop("definition", { lang: true, visible: true }),
  prop("altLabel", { lang: true, multi: true }),
  prop("broader", { kind: "ref", visible: true }),
  prop("narrower", { kind: "ref", derived: true }),
  prop("inScheme", { kind: "ref", derived: true }),
]

afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe("table view", () => {
  it("round-trips through browser storage per project", () => {
    const view = {
      ...DEFAULT_VIEW,
      columns: ["altLabel"],
      sort: "-altLabel",
      missing: "definition",
      status: "active" as const,
      under: "K7Q2PX",
      compare: "en",
    }
    writeTableView("thes", view)
    expect(readTableView("thes")).toEqual(view)
    expect(readTableView("other")).toEqual(DEFAULT_VIEW)
    expect(JSON.parse(window.localStorage.getItem("conserfairy:table:thes")!)).toMatchObject({ v: 1 })
  })

  it("falls back to the default view for older, unknown or broken shapes", () => {
    expect(parseView(JSON.stringify({ columns: ["altLabel"] }))).toBeNull()
    expect(parseView(JSON.stringify({ v: 0, columns: ["altLabel"] }))).toBeNull()
    expect(parseView("{not json")).toBeNull()
    expect(parseView(JSON.stringify({ v: 1, columns: [1], status: "gone", sort: 3 }))).toEqual(DEFAULT_VIEW)
  })

  it("works without storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    expect(() => writeTableView("thes", { ...DEFAULT_VIEW, sort: "code" })).not.toThrow()
    expect(readTableView("thes")).toEqual(DEFAULT_VIEW)
  })

  it("maps the view to the list parameters", () => {
    expect(toQuery({ ...DEFAULT_VIEW, sort: "altLabel", under: "K7Q2PX" }, "de")).toEqual({
      sort: "altLabel",
      lang: "de",
      missing: undefined,
      status: undefined,
      under: "K7Q2PX",
    })
  })

  it("offers stored properties and shown derived ones, defaults from the registry, drops unknown columns", () => {
    expect(pickableColumns(PROPERTIES).map((p) => p.name)).toEqual([
      "notation",
      "definition",
      "altLabel",
      "broader",
      "narrower",
    ])
    expect(shownColumns(DEFAULT_VIEW, PROPERTIES)).toEqual(["definition", "broader", "status"])
    expect(shownColumns({ ...DEFAULT_VIEW, columns: ["removedOne", "altLabel", "inScheme"] }, PROPERTIES)).toEqual([
      "altLabel",
    ])
  })

  it("offers no sort or empty filter the API refuses", () => {
    expect(columnAbilities("altLabel", PROPERTIES)).toEqual({ sort: "altLabel", missing: true })
    expect(columnAbilities("notation", PROPERTIES)).toEqual({ sort: "code", missing: false })
    expect(columnAbilities("narrower", PROPERTIES)).toEqual({ sort: null, missing: false })
    expect(columnAbilities("status", PROPERTIES)).toEqual({ sort: null, missing: false })
  })
})
