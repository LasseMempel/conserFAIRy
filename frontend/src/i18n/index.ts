import i18n from "i18next"
import { initReactI18next } from "react-i18next"
import de from "./de.json"
import en from "./en.json"

export const LANGUAGES = ["de", "en"] as const
export type Language = (typeof LANGUAGES)[number]

const STORAGE_KEY = "conserfairy.language"

function isLanguage(value: string | null | undefined): value is Language {
  return LANGUAGES.includes(value as Language)
}

/** Stored choice, else the browser language, else English. Storage may be unavailable (private mode). */
function initialLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (isLanguage(stored)) return stored
  } catch {
    // fall through to the browser language
  }
  const browser = navigator.language?.slice(0, 2)
  return isLanguage(browser) ? browser : "en"
}

/** Switch the UI language and remember the choice. */
export async function changeLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language)
  try {
    window.localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // not persisted; the switch still applies to this session
  }
}

void i18n.use(initReactI18next).init({
  resources: { de: { translation: de }, en: { translation: en } },
  lng: initialLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false }, // React escapes output (ADR-0018)
})

i18n.on("languageChanged", (language) => {
  document.documentElement.lang = language
})
document.documentElement.lang = i18n.language

export default i18n
