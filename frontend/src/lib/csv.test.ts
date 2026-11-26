import { describe, expect, it } from "vitest"
import { toCsv } from "@/lib/csv"

describe("toCsv", () => {
  it("quotes cells with commas, quotes or line breaks", () => {
    expect(toCsv([["a,b", 'say "hi"', "x\ny", "plain"]])).toBe('"a,b","say ""hi""","x\ny",plain\r\n')
  })

  it("defuses cells a spreadsheet would run as a formula", () => {
    expect(toCsv([["=SUM(A1)", "+1", "-1", "@x", "ok"]])).toBe("'=SUM(A1),'+1,'-1,'@x,ok\r\n")
  })
})
