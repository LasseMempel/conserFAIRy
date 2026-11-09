import { describe, expect, it, vi } from "vitest"
import {
  getAllauthByClientV1AuthSession,
  postAllauthByClientV1AuthProviderSignup,
} from "@/api/allauth/sdk.gen"
import { completeProviderSignup, getSession } from "@/lib/auth-client"

vi.mock("@/api/allauth/sdk.gen", () => ({
  getAllauthByClientV1AuthSession: vi.fn(),
  deleteAllauthByClientV1AuthSession: vi.fn(),
  postAllauthByClientV1AuthProviderSignup: vi.fn(),
}))

const ORCID = "0000-0002-1825-0097"

describe("getSession", () => {
  it("maps a user without public email (Q7)", async () => {
    vi.mocked(getAllauthByClientV1AuthSession).mockResolvedValue({
      data: { data: { user: { id: 1, display: "Jane Doe", orcid: ORCID } }, meta: { is_authenticated: true } },
    } as never)
    expect(await getSession()).toEqual({
      user: { id: "1", name: "Jane Doe", email: null, orcid: ORCID },
      isAuthenticated: true,
    })
    expect(getAllauthByClientV1AuthSession).toHaveBeenCalledWith({ path: { client: "browser" } })
  })

  it("treats 401 as logged out", async () => {
    vi.mocked(getAllauthByClientV1AuthSession).mockResolvedValue({ data: undefined, error: {} } as never)
    expect(await getSession()).toEqual({ user: null, isAuthenticated: false })
  })
})

describe("completeProviderSignup", () => {
  it.each([
    [200, true],
    [409, true],
    [400, false],
  ])("status %i -> %s", async (status, ok) => {
    vi.mocked(postAllauthByClientV1AuthProviderSignup).mockResolvedValue({
      response: new Response(null, { status: status === 200 ? 200 : status }),
    } as never)
    expect(await completeProviderSignup()).toBe(ok)
  })
})
