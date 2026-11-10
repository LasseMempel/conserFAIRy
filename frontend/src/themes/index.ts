/**
 * Instance themes (WP-028). The theme is chosen at build time with `VITE_THEME` (default `neutral`); its tokens live in
 * `src/themes/<name>.css` under `:root[data-theme="<name>"]`. Publisher logos are licensed per instance and stay out of the
 * repository (C5): they are read from the git-ignored `src/themes/<name>/brand/` folder, and a publisher without its logo files
 * is left out.
 */
import appLogo from "@/assets/FAIRification_Tool.png"

/** A logo with a variant for dark backgrounds (dark mode). */
export type Logo = { light: string; dark: string }

export type Publisher = {
  name: string
  url: string
  logo: Logo
  /** Tailwind height class, so both publishers share one optical height. */
  height: string
}

export type Theme = {
  name: string
  appLogo: string
  /** The consortium the app is a service of, shown under the navigation. */
  serviceOf?: { name: string; url: string }
  publishers: Publisher[]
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

const THEMES: Record<string, Theme> = {
  neutral: { name: "neutral", appLogo, publishers: [] },
  nfdi4objects: {
    name: "nfdi4objects",
    appLogo,
    serviceOf: { name: "NFDI4Objects", url: "https://www.nfdi4objects.net/" },
    publishers: [
      ...publisher("nfdi4objects", "nfdi4objects", { name: "NFDI4Objects", url: "https://www.nfdi4objects.net/", height: "h-14" }),
      ...publisher("nfdi4objects", "leiza", { name: "LEIZA", url: "https://www.leiza.de/", height: "h-14" }),
    ],
  },
}

export function resolveTheme(name: string | undefined): Theme {
  return (name && THEMES[name]) || THEMES.neutral
}

/** The theme of this build. */
export const theme = resolveTheme(import.meta.env.VITE_THEME)

/** Puts the theme's tokens in effect (`data-theme` on <html>); the neutral theme uses plain `:root`. */
export function applyTheme(current: Theme = theme, root: HTMLElement = document.documentElement) {
  if (current.name === "neutral") root.removeAttribute("data-theme")
  else root.dataset.theme = current.name
}
