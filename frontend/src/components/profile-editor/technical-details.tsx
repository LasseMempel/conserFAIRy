import { useTranslation } from "react-i18next"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import type { ProfileField } from "@/lib/profile-draft"
import { shortUri } from "@/lib/urls"

/** The semantic side of a field (path, classes, kinds), closed by default: for people who work with the ontology (WP-022). */
export function TechnicalDetails({ field }: { field: ProfileField }) {
  const { t } = useTranslation()
  const rows: [string, string | undefined, string | undefined][] = [
    [t("designer.path"), field.path.map((s) => (s.inverse ? "^" : "") + shortUri(s.property) + (s.class ? ` [${shortUri(s.class)}]` : "")).join(" → "),
      field.path.map((s) => s.property).join("\n")],
    [t("designer.valueKind"), field.value_kind, undefined],
    [t("designer.datatype"), field.datatype && shortUri(field.datatype), field.datatype],
    [t("designer.targetClass"), field.target_class && shortUri(field.target_class), field.target_class],
    [t("designer.nesting"), field.nesting, undefined],
  ]
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button type="button" variant="link" size="sm" className="px-0">{t("designer.technical")}</Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {rows.filter(([, value]) => value).map(([label, value, title]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-words font-mono" title={title}>{value}</dd>
            </div>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  )
}
