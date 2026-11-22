import { useTranslation } from "react-i18next"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LangText } from "@/components/values/lang-text"
import { useMyOrganisations } from "@/hooks/use-organisations"

// Not a segment (segments are slugs: lowercase letters, digits, hyphens), so it never collides with an organisation.
const PERSONAL = "_personal"

/** "Belongs to": a personal project or one of the caller's organisations (`value`: its segment, "" = personal; fixed once the
 * project exists, ADR-0026 C4). Shown only to people who belong to an organisation, so everyone else sees no extra question. */
export function BelongsToField({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (segment: string) => void
}) {
  const { t } = useTranslation()
  const organisations = useMyOrganisations().data ?? []
  if (!organisations.length) return null
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{t("organisations.belongsTo")}</Label>
      <Select value={value || PERSONAL} onValueChange={(next) => onChange(next === PERSONAL ? "" : next)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={PERSONAL}>{t("organisations.personal")}</SelectItem>
          {organisations.map((organisation) => (
            <SelectItem key={organisation.segment} value={organisation.segment}>
              <LangText value={organisation.name} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{t("organisations.belongsToHint")}</p>
    </div>
  )
}
