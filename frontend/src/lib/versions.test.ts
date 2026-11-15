import { describe, expect, it } from "vitest"
import { isValidVersion, nextVersion, VERSION_PATTERN } from "@/lib/versions"
import spec from "../../openapi/app.json"

describe("versions", () => {
  it("uses the server's pattern (OpenAPI schema of ReleaseIn.version)", () => {
    expect(VERSION_PATTERN.source).toBe(spec.components.schemas.ReleaseIn.properties.version.pattern)
  })

  it.each([
    ["1", true],
    ["2.1", true],
    ["2026-11", true],
    ["Version 1", false],
    [" 1", false],
    ["-1", false],
    ["a".repeat(51), false],
  ])("%s is valid: %s", (value, valid) => expect(isValidVersion(value)).toBe(valid))

  it.each([
    [undefined, "1.0"],
    ["1.0", "1.1"],
    ["3", "4"],
    ["1.9", "1.10"],
    ["2026-09", "2026-10"],
    ["1.0-beta", ""],
  ])("after %s comes %s", (latest, next) => expect(nextVersion(latest)).toBe(next))
})
