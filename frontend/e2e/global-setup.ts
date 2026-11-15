import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

/** ORCID's documented test iD; the e2e user is created on first use. */
export const E2E_ORCID = "0000-0002-1825-0097"

const ROOT = path.resolve(import.meta.dirname, "..")

/** Log in without ORCID: the backend command prints a session key, which becomes the browser's session cookie (`conserfairy_sessionid`). */
export default function globalSetup() {
  const sessionKey = execFileSync("uv", ["run", "python", "manage.py", "e2e_session", "--orcid", E2E_ORCID], {
    cwd: path.join(ROOT, "../backend"),
    env: { ...process.env, E2E: "1", DATABASE_URL: process.env.E2E_DATABASE_URL },
    encoding: "utf8",
  }).trim()
  const cookie = {
    name: "conserfairy_sessionid",
    value: sessionKey,
    domain: "127.0.0.1",
    path: "/",
    expires: -1,
    httpOnly: true,
    secure: false,
    sameSite: "Lax",
  }
  mkdirSync(path.join(ROOT, "e2e/.auth"), { recursive: true })
  writeFileSync(path.join(ROOT, "e2e/.auth/session.json"), JSON.stringify({ cookies: [cookie], origins: [] }))
}
