import { useTranslation } from "react-i18next"
import { TechnicalDetails } from "@/components/technical-details"
import type { ProfileField } from "@/lib/profile-draft"
import { shortUri } from "@/lib/urls"

/** The semantic side of a field (path, classes, kinds), closed by default: for people who work with the ontology (WP-022). */
export function FieldTechnicalDetails({ field }: { field: ProfileField }) {
  const { t } = useTranslation()
  return (
    <TechnicalDetails
      rows={[
        {
          label: t("designer.path"),
          mono: true,
          title: field.path.map((s) => s.property).join("\n"),
          value: field.path
            .map((s) => (s.inverse ? "^" : "") + shortUri(s.property) + (s.class ? ` [${shortUri(s.class)}]` : ""))
            .join(" → "),
        },
        { label: t("designer.valueKind"), value: field.value_kind, mono: true },
        {
          label: t("designer.datatype"),
          value: field.datatype && shortUri(field.datatype),
          title: field.datatype ?? undefined,
          mono: true,
        },
        {
          label: t("designer.targetClass"),
          value: field.target_class && shortUri(field.target_class),
          title: field.target_class ?? undefined,
          mono: true,
        },
        { label: t("designer.nesting"), value: field.nesting, mono: true },
      ]}
    />
  )
}
