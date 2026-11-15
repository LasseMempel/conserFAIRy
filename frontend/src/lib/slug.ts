/** Project slugs as the backend accepts them (core/schemas/projects.py; reserved words are checked by the server). */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function isValidSlug(value: string): boolean {
  return value.length >= 3 && value.length <= 40 && SLUG_PATTERN.test(value)
}

/** A slug suggestion from a file name: `KuR Ontologie.ttl` → `kur-ontologie`. */
export function slugFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").toLowerCase()
  return base
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "")
}

/** A slug suggestion from a title: `Restaurierung der Mainzer Schale` → `restaurierung-der-mainzer-schale` (empty if too short). */
export function slugFromTitle(title: string): string {
  const ascii = title.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").toLowerCase()
  const slug = ascii
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "")
  return slug.length >= 3 ? slug : ""
}
