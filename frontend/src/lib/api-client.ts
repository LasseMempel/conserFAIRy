import type { Client } from "@/api/app/client"
import { client as appClient } from "@/api/app/client.gen"
import { client as allauthClient } from "@/api/allauth/client.gen"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/** Django's CSRF token from the `csrftoken` cookie (empty before the first response that sets it). */
export function getCsrfToken(): string {
  for (const cookie of document.cookie.split(";")) {
    const [name, value] = cookie.trim().split("=")
    if (name === "csrftoken") return value
  }
  return ""
}

function configure(client: Client): void {
  client.setConfig({ baseUrl: "", credentials: "same-origin" })
  client.interceptors.request.use((request) => {
    if (!SAFE_METHODS.has(request.method.toUpperCase())) {
      const token = getCsrfToken()
      if (token) request.headers.set("X-CSRFToken", token)
    }
    return request
  })
}

/**
 * Configure the generated clients (app API and allauth): same-origin session cookies, Django's CSRF token on unsafe methods.
 * Called once in main.tsx before the app renders.
 */
export function configureApiClient(): void {
  configure(appClient)
  configure(allauthClient)
}
