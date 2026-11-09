import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"
import i18n from "@/i18n"

// Tests assert English strings unless they switch the language themselves.
void i18n.changeLanguage("en")

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage("en")
})

// jsdom has no matchMedia; theme provider and sidebar query it.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
}
