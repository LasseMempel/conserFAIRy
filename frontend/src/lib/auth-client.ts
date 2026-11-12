/**
 * Thin wrapper over the generated allauth headless client (src/api/allauth/, WP-004): session state for the SPA and the
 * ORCID redirect. CSRF and cookies are configured in src/lib/api-client.ts.
 */
import {
  deleteAllauthByClientV1AuthSession,
  getAllauthByClientV1AuthSession,
  postAllauthByClientV1AuthProviderSignup,
} from "@/api/allauth/sdk.gen"
import { getCsrfToken } from "@/lib/api-client"
import { appPath } from "@/lib/paths"

const BROWSER = { path: { client: "browser" as const } }

/** Absolute URL the provider should redirect back to after OAuth (the SPA's callback page under the path prefix). */
export function authCallbackUrl(): string {
  return `${window.location.origin}${appPath("/auth/callback")}`
}

export interface SessionUser {
  id: string
  name: string
  /** Empty when the ORCID email is private (Q7). */
  email: string | null
  orcid: string | null
  avatar?: string
}

export interface Session {
  user: SessionUser | null
  isAuthenticated: boolean
}

/** The current session; unauthenticated (401) is a normal answer, not an error. */
export async function getSession(): Promise<Session> {
  const { data } = await getAllauthByClientV1AuthSession(BROWSER)
  const user = data?.data.user
  if (!user) return { user: null, isAuthenticated: false }
  return {
    user: { id: String(user.id ?? ""), name: user.display, email: user.email ?? null, orcid: user.orcid ?? null },
    isAuthenticated: data.meta.is_authenticated,
  }
}

export async function logout(): Promise<void> {
  await deleteAllauthByClientV1AuthSession(BROWSER)
}

/** Finish a pending provider signup; 409 (already done, React StrictMode double call) counts as success. */
export async function completeProviderSignup(): Promise<boolean> {
  const { response } = await postAllauthByClientV1AuthProviderSignup({ ...BROWSER, body: {} })
  return Boolean(response && (response.ok || response.status === 409))
}

/**
 * Redirect the browser to the provider's login page. A real form POST (not a request from script): the headless redirect
 * endpoint answers with a 302 to ORCID that the browser must follow (HEADLESS_ONLY).
 */
export function redirectToProvider(providerId: string, callbackUrl: string): void {
  const form = document.createElement("form")
  form.method = "POST"
  form.action = appPath("/_allauth/browser/v1/auth/provider/redirect")
  form.style.display = "none"
  const fields: Record<string, string> = {
    provider: providerId,
    callback_url: callbackUrl,
    process: "login",
    csrfmiddlewaretoken: getCsrfToken(),
  }
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input")
    input.type = "hidden"
    input.name = name
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}
