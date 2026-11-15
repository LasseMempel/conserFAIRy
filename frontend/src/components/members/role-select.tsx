import { useTranslation } from "react-i18next"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ROLES, type Role } from "@/hooks/use-members"

/** A role picker with the translated role names. */
export function RoleSelect({
  id,
  value,
  onChange,
  disabled,
  label,
}: {
  id?: string
  value: Role
  onChange: (role: Role) => void
  disabled?: boolean
  label?: string
}) {
  const { t } = useTranslation()
  return (
    <Select value={value} onValueChange={(role) => onChange(role as Role)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {t(`roles.${role}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
