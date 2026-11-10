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

// jsdom has no ResizeObserver; Radix primitives (radio group, dialog) measure elements with it.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver

// jsdom does not lay out; cmdk scrolls the active item into view.
Element.prototype.scrollIntoView ??= () => {}

// jsdom has no pointer capture; the Radix select opens on pointerdown and calls these.
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
