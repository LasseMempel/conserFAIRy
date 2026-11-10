import { defineConfig, devices } from "@playwright/test"

/**
 * Browser end-to-end tests (WP-020). `make e2e` runs them against the dev servers; they are started here unless already
 * running (CI always starts fresh ones). Login: `global-setup.ts` creates a session with `manage.py e2e_session`.
 */
const CI = Boolean(process.env.CI)

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: 1,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://127.0.0.1:5173",
    storageState: "./e2e/.auth/session.json",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "uv run python manage.py runserver 127.0.0.1:8000 --noreload",
      cwd: "../backend",
      url: "http://127.0.0.1:8000/api/health",
      env: { E2E: "1" },
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
    {
      command: "npm run dev -- --port 5173 --strictPort",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
  ],
})
