import { client } from "@/api/app/client.gen"
import { getCsrfToken } from "@/lib/auth-client"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Configure the generated app API client: same-origin session cookies, and Django's CSRF token on unsafe methods.
 * Called once in main.tsx before the app renders.
 */
export function configureApiClient(): void {
  client.setConfig({ baseUrl: "", credentials: "same-origin" })
  client.interceptors.request.use((request) => {
    if (!SAFE_METHODS.has(request.method.toUpperCase())) {
      const token = getCsrfToken()
      if (token) request.headers.set("X-CSRFToken", token)
    }
    return request
  })
}
