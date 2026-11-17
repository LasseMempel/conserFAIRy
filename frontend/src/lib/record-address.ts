/**
 * Record addresses `<word>/<id>` (WP-148, WP-141): what the UI needs to keep the identifier when a published record's
 * address cannot change (WP-163). `normaliseId` mirrors the backend `RecordAddress.normalise`: change both together.
 */
const UNSAFE = /[^A-Za-z0-9._~-]+/g
const DOTS = /\.{2,}/g
const ENDS = /^[-.]+|[-.]+$/g
const ID_MAX = 200

/** The id an identifier value gives an address; null for an empty result or a value that is not one text or number. */
export function normaliseId(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null
  const text = String(value).replace(UNSAFE, "-").replace(DOTS, ".").replace(ENDS, "")
  return text.slice(0, ID_MAX).replace(ENDS, "") || null
}

/** The id part of an address. */
export const addressId = (address: string) => address.slice(address.indexOf("/") + 1)

type Data = Record<string, unknown>
const isObject = (value: unknown): value is Data => Boolean(value) && typeof value === "object" && !Array.isArray(value)

/**
 * `data` with the identifier of `saved` back: every value that differs from `saved` and gives the address id `wanted`
 * takes its saved value again (the identifier field is not known in the browser; nested `@value`s included).
 */
export function keepIdentifier(data: Data, saved: Data, wanted: string): Data {
  const id = addressId(wanted)
  const walk = (mine: Data, theirs: Data): Data =>
    Object.fromEntries(
      Object.entries(mine).map(([key, value]) => {
        const old = theirs[key]
        if (isObject(value)) return [key, isObject(old) ? walk(value, old) : value]
        return [key, value !== old && old !== undefined && normaliseId(value) === id ? old : value]
      })
    )
  return walk(data, saved)
}
