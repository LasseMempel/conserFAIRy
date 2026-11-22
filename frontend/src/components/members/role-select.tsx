import { useTranslation } from "react-i18next"
import type { RoleName } from "@/components/members/member-types"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** A role picker with the translated role names; `roles` come from the caller (project or organisation roles). */
export function RoleSelect<R extends RoleName>({
  id,
  roles,
  value,
  onChange,
  disabled,
  label,
}: {
  id?: string
  roles: readonly R[]
  value: R
  onChange: (role: R) => void
  disabled?: boolean
  label?: string
}) {
  const { t } = useTranslation()
  return (
    <Select value={value} onValueChange={(role) => onChange(role as R)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {roles.map((role) => (
          <SelectItem key={role} value={role}>
            {t(`roles.${role as RoleName}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
