import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { TriangleAlertIcon } from "lucide-react"
import type { UriOverlapOut } from "@/api/app/types.gen"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { pickLang } from "@/lib/lang"
import { overlapsOf } from "@/lib/uri-overlaps"

function What({ overlap }: { overlap: UriOverlapOut }) {
  const { t } = useTranslation()
  const parts = [
    overlap.uri ? t("uriOverlap.uri") : "",
    overlap.namespace ? t("uriOverlap.namespace") : "",
    overlap.elements ? t("uriOverlap.elements", { count: overlap.elements }) : "",
  ].filter(Boolean)
  return <>{parts.join(", ")}</>
}

/**
 * "Another project already uses these web addresses" (plain words, ADR-0023): only a note, the import or save goes through.
 * Lists the other projects by title with a link; the addresses themselves stay in the technical details.
 */
export function UriOverlapNotice({ warnings }: { warnings: unknown }) {
  const { t, i18n } = useTranslation()
  const overlaps = overlapsOf(warnings)
  if (overlaps.length === 0) return null
  return (
    <Alert>
      <TriangleAlertIcon />
      <AlertTitle>{t("uriOverlap.title")}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {overlaps.map((overlap) => (
            <li key={overlap.project}>
              <Link className="underline" to={`/p/${overlap.project}`}>
                {pickLang(overlap.title, i18n.language)?.text ?? overlap.project}
              </Link>
              {": "}
              <What overlap={overlap} />
            </li>
          ))}
        </ul>
        <p>{t("uriOverlap.hint")}</p>
      </AlertDescription>
    </Alert>
  )
}
