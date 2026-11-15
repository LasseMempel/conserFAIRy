/**
 * Instance themes (WP-028). The theme is chosen at build time with `VITE_THEME` (default `neutral`); its tokens live in
 * `src/themes/<name>.css` under `:root[data-theme="<name>"]`. Publisher logos are licensed per instance and stay out of the
 * repository (C5): they are read from the git-ignored `src/themes/<name>/brand/` folder, and a publisher without its logo files
 * is left out.
 */
import appLogo from "@/assets/FAIRification_Tool.png"
import { privacyTarget, privacyTexts, type PrivacyTarget, type PrivacyTexts } from "@/themes/privacy"

/** A logo with a variant for dark backgrounds (dark mode). */
export type Logo = { light: string; dark: string }

export type Publisher = {
  name: string
  url: string
  logo: Logo
  /** Tailwind height class, so both publishers share one optical height. */
  height: string
}

export type Link = { name: string; url: string }

/** The institution hosting this instance, shown in the header (tools portal left, department right). */
export type Host = { portal: Link; department: Link }

/** Footer lines: license and holder for every build; authors and legal links only where an instance names them. */
export type Credits = {
  license: Link
  holder: string
  years: string
  source: string
  authors?: string[]
  imprint?: string
  privacy?: string
}

export type Theme = {
  name: string
  appLogo: string
  host?: Host
  credits: Credits
  publishers: Publisher[]
  /** Own privacy page (WP-108); without it the footer links to `credits.privacy`. */
  privacy?: PrivacyTexts
}

const brandFiles = import.meta.glob<string>("./*/brand/*.{png,svg}", { eager: true, import: "default" })

/** The brand logo pair of a theme, or undefined when the files are not installed. */
export function brandLogo(files: Record<string, string>, theme: string, base: string): Logo | undefined {
  const find = (name: string) => files[`./${theme}/brand/${name}.svg`] ?? files[`./${theme}/brand/${name}.png`]
  const light = find(base)
  return light ? { light, dark: find(`${base}-white`) ?? light } : undefined
}

function publisher(theme: string, base: string, rest: Omit<Publisher, "logo">): Publisher[] {
  const logo = brandLogo(brandFiles, theme, base)
  return logo ? [{ ...rest, logo }] : []
}

const SOURCE = "https://github.com/LasseMempel/conserFAIRy"

/** The software's license line, the same in every build (H7). */
const SOFTWARE: Credits = {
  license: { name: "MIT License", url: `${SOURCE}/blob/master/LICENSE` },
  holder: "Leibniz-Zentrum für Archäologie (LEIZA)",
  years: "2026",
  source: SOURCE,
}

const LEIZA_DIGITAL = "https://www.leiza.de/forschung/infrastrukturen/digitale-infrastrukturen"

const THEMES: Record<string, Theme> = {
  neutral: { name: "neutral", appLogo, credits: SOFTWARE, publishers: [], privacy: privacyTexts("neutral") },
  nfdi4objects: {
    name: "nfdi4objects",
    appLogo,
    host: {
      portal: { name: "tools.LEIZA", url: LEIZA_DIGITAL },
      department: { name: "LEIZA Department of Scientific IT", url: LEIZA_DIGITAL },
    },
    credits: {
      ...SOFTWARE,
      authors: ["Lasse Mempel-Länger", "Kristina Fischer"],
      imprint: "https://www.leiza.de/impressum",
      privacy: "https://www.leiza.de/datenschutz",
    },
    publishers: [
      ...publisher("nfdi4objects", "nfdi4objects", {
        name: "NFDI4Objects",
        url: "https://www.nfdi4objects.net/",
        height: "h-10",
      }),
      ...publisher("nfdi4objects", "leiza", { name: "LEIZA", url: "https://www.leiza.de/", height: "h-10" }),
    ],
    privacy: privacyTexts("nfdi4objects"),
  },
}

export function resolveTheme(name: string | undefined): Theme {
  return (name && THEMES[name]) || THEMES.neutral
}

/** Where the privacy links of a theme go, or undefined when it names no privacy page. */
export function themePrivacy(current: Theme): PrivacyTarget | undefined {
  return privacyTarget(current.privacy, current.credits.privacy)
}

/** The theme of this build. */
export const theme = resolveTheme(import.meta.env.VITE_THEME)

/** Puts the theme's tokens in effect (`data-theme` on <html>); the neutral theme uses plain `:root`. */
export function applyTheme(current: Theme = theme, root: HTMLElement = document.documentElement) {
  if (current.name === "neutral") root.removeAttribute("data-theme")
  else root.dataset.theme = current.name
}
