import { useTranslation } from "react-i18next"
import { isValidOrcid, orcidUrl } from "@/lib/orcid"

/** A person's ORCID iD as ORCID asks for it (ADR-0023 as amended, Q178): the iD icon linked to the record, the full iD on hover. */
export function OrcidLink({ orcid, name }: { orcid: string; name: string }) {
  const { t } = useTranslation()
  if (!isValidOrcid(orcid)) return null
  const url = orcidUrl(orcid)
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
      aria-label={t("owners.orcid", { name })}
      className="ml-1 inline-flex align-[-0.125em]"
    >
      <svg viewBox="0 0 256 256" className="size-3.5" aria-hidden>
        <circle cx="128" cy="128" r="128" style={{ fill: "var(--orcid)" }} />
        <path
          style={{ fill: "var(--orcid-foreground)" }}
          d="M86.3 186.2H70.9V79.1h15.4v107.1zM108.9 79.1h41.6c39.6 0 57 28.3 57 53.6 0 27.5-21.5 53.6-56.8 53.6h-41.8V79.1zm15.4 93.3h24.5c34.9 0 42.9-26.5 42.9-39.7C191.7 111.2 178 93 148 93h-23.7v79.4zM88.7 56.8c0 5.5-4.5 10.1-10.1 10.1s-10.1-4.6-10.1-10.1c0-5.6 4.5-10.1 10.1-10.1s10.1 4.6 10.1 10.1z"
        />
      </svg>
    </a>
  )
}
