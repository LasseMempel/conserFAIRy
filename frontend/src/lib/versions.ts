/** Release versions as the server accepts them: `VERSION_PATTERN` in backend/core/schemas/releases.py (Q25), mirrored here and
 * compared with the OpenAPI schema by versions.test.ts. */
export const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9.-]{0,49}$/

export function isValidVersion(value: string): boolean {
  return VERSION_PATTERN.test(value)
}

/** The next version after `latest`: its last number counted up (`1.0` → `1.1`, `3` → `4`), `1.0` for the first one, or "" when
 * `latest` does not end in a number. */
export function nextVersion(latest: string | undefined): string {
  if (!latest) return "1.0"
  const match = /^(.*?)(\d+)$/.exec(latest)
  if (!match) return ""
  const next = `${match[1]}${(BigInt(match[2]) + 1n).toString().padStart(match[2].length, "0")}`
  return isValidVersion(next) ? next : ""
}
