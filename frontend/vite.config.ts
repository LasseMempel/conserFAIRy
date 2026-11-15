import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

// The e2e servers (WP-057) point the proxy at their own backend; dev uses :8000.
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000"

/** WP-105: `URL_PREFIX` (environment or root .env, like VITE_THEME): empty = root, else `/name` (lowercase, digits, `-`). */
function urlPrefix(value: string | undefined): string {
  const prefix = value ?? ""
  if (prefix !== "" && !/^\/[a-z0-9-]+$/.test(prefix)) {
    throw new Error(`URL_PREFIX must be empty or like /conserfairy (got ${JSON.stringify(prefix)})`)
  }
  return prefix
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const prefix = urlPrefix(process.env.URL_PREFIX ?? loadEnv(mode, "..", "URL_PREFIX").URL_PREFIX)
  // The dev proxy strips the prefix like nginx does; Django adds it back through FORCE_SCRIPT_NAME.
  const proxied = {
    target: backend,
    changeOrigin: true,
    secure: false,
    rewrite: (path: string) => path.slice(prefix.length),
  }
  return {
    base: `${prefix}/`,
    plugins: [react(), tailwindcss()],
    envDir: "..", // VITE_* settings (e.g. VITE_THEME, WP-028) come from the root .env; only VITE_* reach the browser
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      host: "127.0.0.1",
      proxy: {
        [`${prefix}/api`]: proxied, // app API (django-ninja)
        [`${prefix}/_allauth`]: proxied, // allauth headless
        [`${prefix}/accounts`]: proxied, // OAuth callbacks
      },
    },
  }
})
