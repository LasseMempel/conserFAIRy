/**
 * The app's path prefix (WP-105): Vite's `base` (`URL_PREFIX` + `/`, build time) as `/conserfairy`, or "" at the root.
 * Every absolute path outside the router (API base URL, downloads, the login form, the OAuth callback) goes through here;
 * router links stay relative to the router's `basename`.
 */
export function urlPrefix(): string {
  return import.meta.env.BASE_URL.replace(/\/+$/, "")
}

/** An absolute app path under the prefix: `appPath("/api/x")` → `/conserfairy/api/x`. */
export function appPath(path: string): string {
  return `${urlPrefix()}${path}`
}

/** The router's `basename`: the prefix, or `/` at the root. */
export function routerBasename(): string {
  return urlPrefix() || "/"
}
