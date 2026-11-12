import { afterEach, describe, expect, it, vi } from "vitest"
import { appPath, routerBasename, urlPrefix } from "@/lib/paths"

describe("path prefix (WP-105)", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("is empty at the root", () => {
    vi.stubEnv("BASE_URL", "/")
    expect(urlPrefix()).toBe("")
    expect(appPath("/api/health")).toBe("/api/health")
    expect(routerBasename()).toBe("/")
  })

  it("follows Vite's base under a prefix", () => {
    vi.stubEnv("BASE_URL", "/conserfairy/")
    expect(urlPrefix()).toBe("/conserfairy")
    expect(appPath("/api/health")).toBe("/conserfairy/api/health")
    expect(routerBasename()).toBe("/conserfairy")
  })
})
