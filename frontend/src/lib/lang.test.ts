import { describe, expect, it } from "vitest"
import { pickLang } from "@/lib/lang"

describe("pickLang", () => {
  it("prefers the requested language", () => {
    expect(pickLang({ de: "Haus", en: "House" }, "de-DE")).toEqual({ text: "Haus", lang: "de", fallback: false })
  })

  it("falls back in order, then to any language", () => {
    expect(pickLang({ de: "Haus" }, "fr")).toEqual({ text: "Haus", lang: "de", fallback: true })
    expect(pickLang({ it: "Casa" }, "fr")).toEqual({ text: "Casa", lang: "it", fallback: true })
  })

  it("returns null for empty maps", () => {
    expect(pickLang({}, "de")).toBeNull()
    expect(pickLang(undefined, "de")).toBeNull()
    expect(pickLang({ de: "" }, "de")).toBeNull()
  })
})
