/** Language maps (`{"de": "…", "en": "…"}`, domain model § Resource data format) resolved for display. */
export type LangMap = Record<string, string>

export type LangPick = { text: string; lang: string; fallback: boolean }

/** The value in `lang`; otherwise the first non-empty value in `fallbacks`, then any language. */
export function pickLang(
  map: LangMap | null | undefined,
  lang: string,
  fallbacks: string[] = ["en", "de"]
): LangPick | null {
  if (!map) return null
  const short = lang.split("-")[0]
  if (map[short]) return { text: map[short], lang: short, fallback: false }
  const order = [...fallbacks, ...Object.keys(map)]
  const found = order.find((tag) => map[tag])
  return found ? { text: map[found], lang: found, fallback: true } : null
}

/** The name of a language tag in the UI language (`de` → "German"); the tag itself when the browser does not know it. */
export function languageName(tag: string, lang: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: "language" }).of(tag) ?? tag
  } catch {
    return tag
  }
}
