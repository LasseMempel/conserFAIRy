import { useTranslation } from "react-i18next"

/** One plain sentence that explains a technical term where it is first shown (ADR-0023, tier 3). */
export function TermHint({ term }: { term: "classes" | "properties" }) {
  const { t } = useTranslation()
  return <p className="max-w-prose text-sm text-muted-foreground">{t(`ontology.hints.${term}`)}</p>
}
