/** ORCID iDs as the backend accepts them (`core/schemas/fields.py: ORCID_PATTERN`). */
export const ORCID_PATTERN = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/

export function isValidOrcid(value: string): boolean {
  return ORCID_PATTERN.test(value)
}

/** The public ORCID record page of an iD (production registry). */
export function orcidUrl(orcid: string): string {
  return `https://orcid.org/${orcid}`
}
