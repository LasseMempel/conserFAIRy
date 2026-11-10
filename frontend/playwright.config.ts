import { defineConfig, devices } from "@playwright/test"

/**
 * Browser end-to-end tests (WP-020). `make e2e` recreates the throw-away database `<db>_e2e` and passes it as `E2E_DATABASE_URL`
 * (WP-057); Playwright always starts its own servers on 8001/5174, so running dev servers and the dev database are never touched.
 * Login: `global-setup.ts` creates a session with `manage.py e2e_session` in the same database.
 */
const CI = Boolean(process.env.CI)
const DATABASE_URL = process.env.E2E_DATABASE_URL
if (!DATABASE_URL) throw new Error("E2E_DATABASE_URL is not set: run the e2e tests with `make e2e`.")
const BACKEND = "http://127.0.0.1:8001"
const FRONTEND = "http://127.0.0.1:5174"

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: 1,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: FRONTEND,
    storageState: "./e2e/.auth/session.json",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "uv run python manage.py runserver 127.0.0.1:8001 --noreload",
      cwd: "../backend",
      url: `${BACKEND}/api/health`,
      env: {
        E2E: "1",
        DATABASE_URL,
        CSRF_TRUSTED_ORIGINS: FRONTEND,
        CORS_ALLOWED_ORIGINS: FRONTEND,
        FRONTEND_BASE_URL: FRONTEND,
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run dev -- --port 5174 --strictPort",
      url: FRONTEND,
      env: { BACKEND_URL: BACKEND },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
