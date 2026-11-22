import { useTranslation } from "react-i18next"
import type { ReleaseRef } from "@/api/app/types.gen"
import { useReleaseClasses } from "@/hooks/use-profile"
import { pickLang, type LangMap } from "@/lib/lang"
import { localName } from "@/lib/class-forms"
import { withoutCode } from "@/lib/forms-draft"

/** Plain names of the classes of the data model release a form builds on (WP-156): labels without codes (ADR-0023). */
export function useClassNames(ontology: ReleaseRef) {
  const { t, i18n } = useTranslation()
  const classes = useReleaseClasses(ontology.project, ontology.version)
  const labelOf = (uri: string): LangMap => {
    const label = classes.data?.find((c) => c.uri === uri)?.label ?? {}
    return Object.fromEntries(Object.entries(label).map(([lang, text]) => [lang, withoutCode(text)]))
  }
  /** The class name in the UI language; the class's local name when the data model has no label (ADR-0031 § 3). */
  const nameOf = (uri: string) => pickLang(labelOf(uri), i18n.language)?.text || localName(uri) || t("designer.unnamed")
  return { classes, labelOf, nameOf }
}
