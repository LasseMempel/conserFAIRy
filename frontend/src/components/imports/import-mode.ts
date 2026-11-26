import type { ImportAddresses, ImportKind, ImportMode } from "@/hooks/use-import"

/**
 * The ADR-0020 answers: frozen or editable → (ontology) continue or reuse → namespace; continued vocabularies and data models
 * also choose their addresses (WP-219): `fileAddresses` false (the default) gives every own entry a conserFAIRy address.
 */
export type ModeAnswers = {
  editable: boolean
  reuse: boolean
  ownNamespace: boolean
  namespace: string
  fileAddresses: boolean
}

export const INITIAL_ANSWERS: ModeAnswers = {
  editable: false,
  reuse: false,
  ownNamespace: false,
  namespace: "",
  fileAddresses: false,
}

export function modeOf(kind: ImportKind, answers: ModeAnswers): ImportMode {
  if (!answers.editable) return "frozen"
  return kind === "ontology" && answers.reuse ? "reused" : "continued"
}

/** Applies a change; a change of the mode resets the addresses answer to its default. */
export function withAnswers(kind: ImportKind, answers: ModeAnswers, patch: Partial<ModeAnswers>): ModeAnswers {
  const next = { ...answers, ...patch }
  return modeOf(kind, next) === modeOf(kind, answers) ? next : { ...next, fileAddresses: INITIAL_ANSWERS.fileAddresses }
}

/** The namespace to send: continued → the typed (or detected) one; reused → own or none (conserFAIRy); profiles have none. */
export function namespaceOf(kind: ImportKind, answers: ModeAnswers): string | undefined {
  const mode = modeOf(kind, answers)
  if (kind === "profile" || mode === "frozen") return undefined
  if (mode === "reused" && !answers.ownNamespace) return undefined
  return answers.namespace.trim() || undefined
}

/** Whether the addresses question is asked: own work that is continued, except forms (they have no entries of their own). */
export function asksAddresses(kind: ImportKind, answers: ModeAnswers): boolean {
  return kind !== "profile" && modeOf(kind, answers) === "continued"
}

/** The `addresses` to send: only where the question is asked (the server refuses it elsewhere, WP-219). */
export function addressesOf(kind: ImportKind, answers: ModeAnswers): ImportAddresses | undefined {
  if (!asksAddresses(kind, answers)) return undefined
  return answers.fileAddresses ? "file" : "conserfairy"
}
