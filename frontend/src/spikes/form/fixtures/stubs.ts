/** WP-019 stubs: a picker returning fixed ConceptRefs and existing person references (no backend). */
export interface ConceptRef {
  uri: string
  label: Record<string, string>
  unverified?: boolean
}

export interface EntityRef {
  ref: string
}

export const CONCEPTS: ConceptRef[] = [
  { uri: "https://www.w3id.org/archlink/terms/conservationthesaurus/A1", label: { de: "Eisen", en: "iron" } },
  { uri: "https://www.w3id.org/archlink/terms/conservationthesaurus/A2", label: { de: "Bronze", en: "bronze" } },
  { uri: "https://www.w3id.org/archlink/terms/conservationthesaurus/A3", label: { de: "Länge", en: "length" } },
]

export const PEOPLE: { ref: string; name: string }[] = [
  { ref: "P1", name: "Jane Doe" },
  { ref: "P2", name: "Max Mustermann" },
]

export function label(map: Record<string, string> | undefined, language: string): string {
  if (!map) return ""
  return map[language] ?? Object.values(map)[0] ?? ""
}
