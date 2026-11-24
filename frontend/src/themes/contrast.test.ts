import { describe, expect, it } from "vitest"

/** WCAG 2.1 contrast of every theme × mode (WP-028): text pairs ≥ 4.5:1, focus ring ≥ 3:1 against the background. */
const TEXT_PAIRS = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["primary-foreground", "primary"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["muted-foreground", "background"],
  ["destructive-foreground", "destructive"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-primary-foreground", "sidebar-primary"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["graph-term-foreground", "graph-term"],
  ["graph-built-on-foreground", "graph-built-on"],
] as const

function luminance(hex: string): number {
  const channels = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Token blocks of a theme file: selector → { token: #hex }. */
function blocks(css: string): Map<string, Record<string, string>> {
  const result = new Map<string, Record<string, string>>()
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const tokens: Record<string, string> = {}
    for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) tokens[name] = value.trim()
    result.set(selector.trim(), tokens)
  }
  return result
}

const themeFiles = import.meta.glob<string>("./*.css", { query: "?raw", import: "default", eager: true })

describe.each(Object.keys(themeFiles))("theme %s", (file) => {
  const all = blocks(themeFiles[file])
  const [light, dark] = [...all.values()]
  const modes = { light, dark: { ...light, ...dark } }

  it("has a light and a dark block", () => {
    expect(all.size).toBe(2)
  })

  it.each(Object.keys(modes) as (keyof typeof modes)[])("%s mode meets WCAG AA", (mode) => {
    const tokens = modes[mode]
    for (const [fg, bg] of TEXT_PAIRS) {
      expect(contrast(tokens[fg], tokens[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(tokens.ring, tokens.background), "ring on background").toBeGreaterThanOrEqual(3)
  })
})

it("checks both themes", () => {
  expect(Object.keys(themeFiles).sort()).toEqual(["./neutral.css", "./nfdi4objects.css"])
})

it("computes known contrasts", () => {
  expect(contrast("#ffffff", "#000000")).toBeCloseTo(21)
  expect(contrast("#ffffff", "#0084ff")).toBeLessThan(4.5) // why primary buttons are Dunkelblau (C1)
})
