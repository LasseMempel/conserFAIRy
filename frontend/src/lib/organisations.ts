/** A plain name for an identifier link: its host without `www.` ("ror.org"), so the page never shows the full address
 * (ADR-0023); the addresses are in "Technical details". Without a host the value itself (shown as text, never as a link). */
export function identifierName(iri: string): string {
  try {
    return new URL(iri).hostname.replace(/^www\./, "") || iri
  } catch {
    return iri
  }
}
