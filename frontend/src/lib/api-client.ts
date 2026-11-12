import type { Client } from "@/api/app/client"
import { client as appClient } from "@/api/app/client.gen"
import { client as allauthClient } from "@/api/allauth/client.gen"
import { urlPrefix } from "@/lib/paths"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/** Django's `CSRF_COOKIE_NAME` (WP-105): our own name, so another app's `csrftoken` on the same host is never read. */
export const CSRF_COOKIE_NAME = "conserfairy_csrftoken"

/** Django's CSRF token from its cookie (empty before the first response that sets it). */
export function getCsrfToken(): string {
  for (const cookie of document.cookie.split(";")) {
    const [name, value] = cookie.trim().split("=")
    if (name === CSRF_COOKIE_NAME) return value
  }
  return ""
}

function configure(client: Client): void {
  client.setConfig({ baseUrl: urlPrefix(), credentials: "same-origin" })
  client.interceptors.request.use((request) => {
    if (!SAFE_METHODS.has(request.method.toUpperCase())) {
      const token = getCsrfToken()
      if (token) request.headers.set("X-CSRFToken", token)
    }
    return request
  })
}

/**
 * Configure the generated clients (app API and allauth): the path prefix as base URL, same-origin session cookies, Django's
 * CSRF token on unsafe methods.
 * Called once in main.tsx before the app renders.
 */
export function configureApiClient(): void {
  configure(appClient)
  configure(allauthClient)
}
