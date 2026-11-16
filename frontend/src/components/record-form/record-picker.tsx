import { useState } from "react"
import { useTranslation } from "react-i18next"
import { CreateRecordDialog } from "@/components/record-form/create-record-dialog"
import { useFormState } from "@/components/record-form/form-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useProject } from "@/hooks/use-projects"
import { useRecord, useRecordSearch } from "@/hooks/use-records"
import { formOfType } from "@/lib/record-classes"
import { recordTitle } from "@/lib/records"

type PickerProps = {
  id: string
  value: string | undefined
  targetClass?: string
  onChange: (address: string) => void
  describedBy?: string
}

/** The picked record by its name (its address when it cannot be loaded), with "Change" to pick another. */
function Picked({ value, onClear }: { value: string; onClear?: () => void }) {
  const { t } = useTranslation()
  const { slug } = useFormState()
  const record = useRecord(slug, value)
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-medium">
        {record.data ? recordTitle(record.data, t) : record.isError ? value : t("common.loading")}
      </span>
      {onClear && (
        <Button type="button" size="sm" variant="ghost" onClick={onClear}>
          {t("recordForm.changePick")}
        </Button>
      )}
    </div>
  )
}

/**
 * *Pick existing* (WP-135, ADR-0028 § 3, 6): search this project's records of the target class by name or address, pick one, or
 * create one with the target class form in a dialog (only when the pinned form has that class form).
 */
export function RecordPicker({ id, value, targetClass, onChange, describedBy }: PickerProps) {
  const { t } = useTranslation()
  const { slug, readOnly } = useFormState()
  const [text, setText] = useState("")
  const search = useRecordSearch(slug, targetClass, text, !value && !readOnly)
  const project = useProject(slug)
  const form = project.data ? formOfType(project.data, targetClass) : undefined
  const version = project.data?.pinned_profile?.version
  if (value) return <Picked value={value} onClear={readOnly ? undefined : () => onChange("")} />
  if (readOnly) return <p className="text-xs text-muted-foreground">{t("common.none")}</p>
  const items = search.data?.items ?? []
  return (
    <div className="grid gap-2">
      <Input
        id={id}
        value={text}
        aria-describedby={describedBy}
        placeholder={t("recordForm.searchRecords")}
        onChange={(e) => setText(e.target.value)}
      />
      {items.length > 0 && (
        <ul className="grid gap-1" aria-label={t("recordForm.searchResults")}>
          {items.map((record) => (
            <li key={record.id}>
              <Button type="button" size="sm" variant="ghost" onClick={() => onChange(record.id)}>
                {recordTitle(record, t)}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {search.data && !items.length && (
        <p className="text-xs text-muted-foreground">
          {text.trim() ? t("recordForm.noRecordsFound") : t("recordForm.noRecordsOfClass")}
        </p>
      )}
      {form && version && <CreateRecordDialog slug={slug} version={version} form={form} onCreated={onChange} />}
    </div>
  )
}
