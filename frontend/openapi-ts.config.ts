import { defineConfig, type UserConfig } from "@hey-api/openapi-ts"

/**
 * Generated API clients (AGENTS.md § Frontend conventions). One entry per OpenAPI spec; WP-004 adds the allauth spec the same way.
 * Input: the committed spec written by `make api`, or a running backend via OPENAPI_APP_URL
 * (e.g. http://127.0.0.1:8000/api/openapi.json).
 */
function client(name: string, input: string): UserConfig {
  return {
    input,
    output: { path: `src/api/${name}`, postProcess: ["prettier"] },
    plugins: ["@hey-api/client-fetch", "@hey-api/sdk", "@tanstack/react-query"],
  }
}

export default defineConfig([client("app", process.env.OPENAPI_APP_URL ?? "./openapi/app.json")])
