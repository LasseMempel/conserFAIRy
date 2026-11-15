import {
  childUi,
  children,
  isEmpty,
  pointer,
  type Json,
  type Obligation,
  type Ui,
} from "@/components/record-form/schema"

export const LEVELS: Obligation[] = ["mandatory", "conditional", "recommended", "optional"]
export const DEFAULT_LEVELS: Obligation[] = ["mandatory", "conditional"]

export type VisibilityContext = {
  levels: ReadonlySet<Obligation>
  /** Pointers with a structure error; such fields are always shown. */
  errors: ReadonlySet<string>
}

/**
 * Whether a node is shown under the obligation filter (WP-024 D8). A node with its own obligation is shown when its level is
 * selected, when it holds a value or when it has an error. Intermediate steps have no obligation of their own and are shown when
 * any of their children is. Fields inside a hidden section stay hidden: they matter only once the section is filled.
 */
export function isVisible(ui: Ui, value: Json, at: string, ctx: VisibilityContext): boolean {
  const own = ui["ui:obligation"]
  if (own) return ctx.levels.has(own) || !isEmpty(value) || hasErrorBelow(at, ctx.errors)
  const inner = ui.items ?? ui
  const items = ui.items ? (Array.isArray(value) && value.length ? value : [undefined]) : [value]
  return items.some((item, index) =>
    children(inner).some((key) => {
      const where = at + pointer(ui.items ? [index, key] : [key])
      return isVisible(childUi(inner, key), (item as Record<string, Json> | undefined)?.[key], where, ctx)
    })
  )
}

function hasErrorBelow(at: string, errors: ReadonlySet<string>): boolean {
  for (const error of errors) if (error === at || error.startsWith(at + "/")) return true
  return false
}

/** The group of a root node: its own `ui:group`, else the first group found among its descendants (intermediate steps). */
export function groupOf(ui: Ui): string | undefined {
  if (ui["ui:group"]) return ui["ui:group"]
  const inner = ui.items ?? ui
  for (const key of children(inner)) {
    const found = groupOf(childUi(inner, key))
    if (found) return found
  }
  return undefined
}

const STORAGE_KEY = "conserfairy.record-form.levels"

/** The obligation levels the viewer chose last time (per browser; storage may be unavailable). */
export function loadLevels(): Obligation[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as unknown
    if (Array.isArray(stored)) return LEVELS.filter((level) => stored.includes(level))
  } catch {
    // no storage or unreadable value: defaults
  }
  return DEFAULT_LEVELS
}

export function saveLevels(levels: Obligation[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(levels))
  } catch {
    // private mode or blocked storage: the choice lasts for this page only
  }
}
