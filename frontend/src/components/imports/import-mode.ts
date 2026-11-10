import type { ImportKind, ImportMode } from "@/hooks/use-import"

/** The ADR-0020 answers: frozen or editable → (ontology) continue or reuse → namespace. */
export type ModeAnswers = { editable: boolean; reuse: boolean; ownNamespace: boolean; namespace: string }

export const INITIAL_ANSWERS: ModeAnswers = { editable: false, reuse: false, ownNamespace: false, namespace: "" }

export function modeOf(kind: ImportKind, answers: ModeAnswers): ImportMode {
  if (!answers.editable) return "frozen"
  return kind === "ontology" && answers.reuse ? "reused" : "continued"
}

/** The namespace to send: continued → the typed (or detected) one; reused → own or none (conserFAIRy); profiles have none. */
export function namespaceOf(kind: ImportKind, answers: ModeAnswers): string | undefined {
  const mode = modeOf(kind, answers)
  if (kind === "profile" || mode === "frozen") return undefined
  if (mode === "reused" && !answers.ownNamespace) return undefined
  return answers.namespace.trim() || undefined
}
