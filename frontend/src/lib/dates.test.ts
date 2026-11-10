import { describe, expect, it } from "vitest"
import { formatIsoDate, parseIsoDate } from "@/lib/dates"

describe("ISO dates", () => {
  it("round-trips a calendar date without a time-zone shift", () => {
    expect(formatIsoDate(parseIsoDate("2026-03-01")!)).toBe("2026-03-01")
    expect(formatIsoDate(parseIsoDate("0050-06-15")!)).toBe("0050-06-15")
  })
  it("ignores free text and impossible dates", () => {
    expect(parseIsoDate("1990er")).toBeUndefined()
    expect(parseIsoDate("2026-02-30")).toBeUndefined()
    expect(parseIsoDate(undefined)).toBeUndefined()
  })
})
