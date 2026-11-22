import { useTranslation } from "react-i18next"
import { ExternalLink } from "@/components/values/external-link"
import { identifierName } from "@/lib/organisations"

/** The organisation's entries in other registers (ROR, Wikidata, …) as external links; only http(s) addresses become links
 * (`ExternalLink` → `safeHttpUrl`, ADR-0018). */
export function OrganisationIdentifiers({ identifiers }: { identifiers: string[] }) {
  const { t } = useTranslation()
  if (identifiers.length === 0) return null
  return (
    <section aria-labelledby="organisation-identifiers-h" className="grid gap-1">
      <h2 id="organisation-identifiers-h" className="text-lg font-semibold">
        {t("organisations.identifiers")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("organisations.identifiersHint")}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {identifiers.map((iri) => (
          <li key={iri}>
            <ExternalLink href={iri}>{identifierName(iri)}</ExternalLink>
          </li>
        ))}
      </ul>
    </section>
  )
}
