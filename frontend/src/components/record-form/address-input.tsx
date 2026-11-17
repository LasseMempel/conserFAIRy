import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { safeHttpUrl } from "@/lib/urls"

/** A web address typed by hand (ADR-0028 § 6); only an http(s) address can be used (ADR-0018), anything else never reaches the data. */
export function AddressInput({
  id,
  describedBy,
  onPick,
  onCancel,
}: {
  id: string
  describedBy?: string
  onPick: (uri: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState("")
  const href = safeHttpUrl(text.trim())
  const invalid = text.trim() !== "" && !href
  return (
    <div className="grid gap-2">
      <Input
        id={id}
        value={text}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        placeholder={t("recordForm.uriPlaceholder")}
        onChange={(e) => setText(e.target.value)}
      />
      {invalid && <p className="text-xs text-destructive">{t("recordForm.uriInvalid")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={!href} onClick={() => href && onPick(href)}>
          {t("recordForm.useAddress")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  )
}
