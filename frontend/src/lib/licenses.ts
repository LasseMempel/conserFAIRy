/**
 * A readable name for well-known license web addresses ("CC BY 4.0"), so plain-language screens do not show the address itself
 * (ADR-0023); unknown licenses are shown by host name ("example.org license"), never by full address.
 */
export function licenseName(url: string): string {
  const cc = url.match(/creativecommons\.org\/licenses\/([a-z-]+)\/(\d\.\d)/i)
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}`
  const zero = url.match(/creativecommons\.org\/publicdomain\/zero\/(\d\.\d)/i)
  if (zero) return `CC0 ${zero[1]}`
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

/** The licenses a new form offers (WP-112 D2), the first is the default; any other license is given by its web address. */
export const COMMON_LICENSES = [
  "https://creativecommons.org/licenses/by/4.0/",
  "https://creativecommons.org/licenses/by-sa/4.0/",
  "https://creativecommons.org/publicdomain/zero/1.0/",
] as const

/** Whether `value` is a usable license web address (http or https). */
export function isLicense(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol)
  } catch {
    return false
  }
}
