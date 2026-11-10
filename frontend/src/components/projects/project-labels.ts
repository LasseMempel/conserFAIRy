import { KINDS, type Kind } from "@/hooks/use-projects"

/** Enumerations of `ProjectOut` (typed as plain strings in the API spec) that have translated labels. */
export const ORIGINS = ["new", "frozen", "continued", "reused"] as const
export const STATUSES = ["staging", "draft", "released"] as const
export const VISIBILITIES = ["private", "public"] as const

export function oneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value)
}

export function isKind(value: string): value is Kind {
  return oneOf(KINDS, value)
}
