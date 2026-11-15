import { afterEach, describe, expect, it, vi } from "vitest"
import { client } from "@/api/app/client.gen"
import { configureApiClient, getCsrfToken } from "@/lib/api-client"

describe("configureApiClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    for (const name of ["conserfairy_csrftoken", "csrftoken"])
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`
  })

  async function send(method: "get" | "post") {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { headers: { "Content-Type": "application/json" } }))
    vi.stubGlobal("fetch", fetchMock)
    configureApiClient()
    // jsdom's Request needs an absolute URL; in the browser the configured relative base is used.
    await client[method]({ baseUrl: "http://localhost", url: "/api/projects", fetch: fetchMock })
    return fetchMock.mock.calls[0][0] as Request
  }

  it("sends the CSRF token on unsafe methods", async () => {
    document.cookie = "conserfairy_csrftoken=abc123"
    const request = await send("post")
    expect(request.headers.get("X-CSRFToken")).toBe("abc123")
    expect(request.credentials).toBe("same-origin")
  })

  it("does not send it on safe methods", async () => {
    document.cookie = "conserfairy_csrftoken=abc123"
    const request = await send("get")
    expect(request.headers.get("X-CSRFToken")).toBeNull()
  })

  it("reads only its own cookie name, never another app's csrftoken on the same host (WP-105)", () => {
    document.cookie = "csrftoken=other-app"
    expect(getCsrfToken()).toBe("")
    document.cookie = "conserfairy_csrftoken=ours"
    expect(getCsrfToken()).toBe("ours")
  })

  it.each([
    ["/", ""],
    ["/conserfairy/", "/conserfairy"],
  ])("uses the path prefix as base URL (BASE_URL %s)", (base, expected) => {
    vi.stubEnv("BASE_URL", base)
    configureApiClient()
    expect(client.getConfig().baseUrl).toBe(expected)
  })
})
