import { afterEach, describe, expect, it, vi } from "vitest"
import { client } from "@/api/app/client.gen"
import { configureApiClient } from "@/lib/api-client"

describe("configureApiClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT"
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
    document.cookie = "csrftoken=abc123"
    const request = await send("post")
    expect(request.headers.get("X-CSRFToken")).toBe("abc123")
    expect(request.credentials).toBe("same-origin")
  })

  it("does not send it on safe methods", async () => {
    document.cookie = "csrftoken=abc123"
    const request = await send("get")
    expect(request.headers.get("X-CSRFToken")).toBeNull()
  })
})
