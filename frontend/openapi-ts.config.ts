import { defineConfig, type UserConfig } from "@hey-api/openapi-ts"

/**
 * Generated API clients (AGENTS.md § Frontend conventions). One entry per OpenAPI spec; WP-004 adds the allauth spec the same way.
 * Input: the committed spec written by `make api`, or a running backend via OPENAPI_APP_URL
 * (e.g. http://127.0.0.1:8000/api/openapi.json).
 */
function client(name: string, input: string, plugins: UserConfig["plugins"] = DEFAULT_PLUGINS): UserConfig {
  return { input, output: { path: `src/api/${name}`, postProcess: ["prettier"] }, plugins }
}

const DEFAULT_PLUGINS: UserConfig["plugins"] = ["@hey-api/client-fetch", "@hey-api/sdk", "@tanstack/react-query"]

export default defineConfig([
  client("app", process.env.OPENAPI_APP_URL ?? "./openapi/app.json"),
  // allauth headless (WP-004); wrapped by src/lib/auth-client.ts, which owns the session query.
  client("allauth", "./openapi/allauth.json", ["@hey-api/client-fetch", "@hey-api/sdk"]),
])
