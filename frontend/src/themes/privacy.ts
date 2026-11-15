/**
 * Privacy text of an instance (WP-108, Q6 P2): `src/themes/<theme>/privacy.{de,en}.json`, structured data rendered by
 * `PrivacyText` (never HTML, ADR-0018). A theme without these files links to its external `credits.privacy` page, if any.
 */
import type { Language } from "@/i18n"

export type PrivacyLink = { label: string; href: string }

/** One block of a section: a paragraph, a bullet list, a list of links, or a part the data protection officer still fills in. */
export type PrivacyBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "links"; links: PrivacyLink[] }
  | { type: "placeholder"; text: string }

export type PrivacySection = { heading: string; blocks: PrivacyBlock[] }

export type PrivacyText = {
  title: string
  /** ISO date of the data protection officer's approval; `null` while the text is a draft. */
  approvedOn: string | null
  sections: PrivacySection[]
}

export type PrivacyTexts = Partial<Record<Language, PrivacyText>>

const files = import.meta.glob<PrivacyText>("./*/privacy.*.json", { eager: true, import: "default" })

/** The privacy texts of a theme by language, or undefined when it has none. */
export function privacyTexts(theme: string, found: Record<string, PrivacyText> = files): PrivacyTexts | undefined {
  const texts: PrivacyTexts = {}
  for (const language of ["de", "en"] as const) {
    const text = found[`./${theme}/privacy.${language}.json`]
    if (text) texts[language] = text
  }
  return Object.keys(texts).length ? texts : undefined
}

/** The text in `language`, else the other one. */
export function pickPrivacyText(texts: PrivacyTexts | undefined, language: string): PrivacyText | undefined {
  if (!texts) return undefined
  return texts[language.slice(0, 2) as Language] ?? texts.en ?? texts.de
}

/** Where "privacy" links go: the own page when the theme has a text, else the external page of `credits.privacy`. */
export type PrivacyTarget = { internal: true; to: "/privacy" } | { internal: false; href: string }

export function privacyTarget(
  texts: PrivacyTexts | undefined,
  external: string | undefined
): PrivacyTarget | undefined {
  if (texts) return { internal: true, to: "/privacy" }
  return external ? { internal: false, href: external } : undefined
}
