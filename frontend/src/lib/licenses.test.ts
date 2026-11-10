import { describe, expect, it } from "vitest"
import { licenseName } from "@/lib/licenses"

describe("licenseName", () => {
  it.each([
    ["https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0"],
    ["http://creativecommons.org/licenses/by-sa/4.0", "CC BY-SA 4.0"],
    ["https://creativecommons.org/publicdomain/zero/1.0/", "CC0 1.0"],
    ["https://example.org/license.html", "example.org"],
    ["all rights reserved", "all rights reserved"],
  ])("%s → %s", (url, name) => {
    expect(licenseName(url)).toBe(name)
  })
})
