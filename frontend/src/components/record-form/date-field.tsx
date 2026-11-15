import { useState } from "react"
import { CalendarIcon } from "lucide-react"
import { de, enUS } from "react-day-picker/locale"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatIsoDate, parseIsoDate } from "@/lib/dates"

/** A date: free text input (dirty dates stay possible, the backend warns) plus a calendar that writes `YYYY-MM-DD` (WP-069 D1). */
export function DateField({
  id,
  value,
  onChange,
  readOnly,
  describedBy,
}: {
  id: string
  value: string | undefined
  onChange: (value: string | undefined) => void
  readOnly: boolean
  describedBy?: string
}) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const selected = parseIsoDate(value)
  return (
    <div className="flex items-center gap-2">
      <Input
        id={id}
        aria-describedby={describedBy}
        readOnly={readOnly}
        className="w-48"
        placeholder={t("recordForm.datePlaceholder")}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)}
      />
      {!readOnly && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label={t("recordForm.pickDate")}>
              <CalendarIcon aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              captionLayout="dropdown"
              selected={selected}
              defaultMonth={selected}
              locale={i18n.language.startsWith("de") ? de : enUS}
              startMonth={new Date(1000, 0)}
              endMonth={new Date(2100, 11)}
              onSelect={(date) => {
                if (date) onChange(formatIsoDate(date))
                setOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}
